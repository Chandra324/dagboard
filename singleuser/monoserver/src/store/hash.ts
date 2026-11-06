// The object hash and size of the multi-user edition's object store, sos: the SHA-256 of an
// Any's type URL followed by its value, and the value's length. The value is the message in
// binary as the API gateway writes it when it reads an Any from JSON, which is Go's
// deterministic encoding: fields in number order, and map entries sorted by key.

import { ScalarType, type DescField, type DescMessage, type MessageShape } from '@bufbuild/protobuf';
import { reflect, type ReflectList, type ReflectMap, type ReflectMessage } from '@bufbuild/protobuf/reflect';
import { BinaryWriter, WireType } from '@bufbuild/protobuf/wire';

/** The message in Go's deterministic binary encoding, as protojson packs it into an Any. */
export function deterministicBinary<Desc extends DescMessage>(schema: Desc, message: MessageShape<Desc>): Uint8Array {
  const writer = new BinaryWriter();
  writeMessage(writer, reflect(schema, message));
  return writer.finish();
}

/** The hash sos gives an object: SHA-256 of the type URL's UTF-8 bytes, then the value. */
export async function objectHash(typeUrl: string, value: Uint8Array): Promise<Uint8Array> {
  const url = new TextEncoder().encode(typeUrl);
  const content = new Uint8Array(url.length + value.length);
  content.set(url);
  content.set(value, url.length);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', content));
}

// protobuf-es writes map entries in the order of their object's keys, where keys that look like
// array indices come first, so it can't give Go's order. The shared protos are proto3, so there
// are no groups, and messages read from the gateway's JSON have no unknown fields.
function writeMessage(writer: BinaryWriter, msg: ReflectMessage): void {
  for (const field of msg.sortedFields) {
    if (!msg.isSet(field)) {
      continue;
    }
    switch (field.fieldKind) {
      case 'scalar':
      case 'enum': {
        const type = scalarType(field);
        writer.tag(field.number, wireType(type));
        writeScalar(writer, type, msg.get(field));
        break;
      }
      case 'message':
        writer.tag(field.number, WireType.LengthDelimited).fork();
        writeMessage(writer, msg.get(field) as ReflectMessage);
        writer.join();
        break;
      case 'list':
        writeList(writer, field, msg.get(field) as ReflectList);
        break;
      case 'map':
        writeMap(writer, field, msg.get(field) as ReflectMap);
        break;
    }
  }
}

function writeList(writer: BinaryWriter, field: DescField & { fieldKind: 'list' }, list: ReflectList): void {
  if (field.listKind === 'message') {
    for (const item of list) {
      writer.tag(field.number, WireType.LengthDelimited).fork();
      writeMessage(writer, item as ReflectMessage);
      writer.join();
    }
    return;
  }
  const type = field.listKind === 'enum' ? ScalarType.INT32 : field.scalar;
  if (field.packed) {
    writer.tag(field.number, WireType.LengthDelimited).fork();
    for (const item of list) {
      writeScalar(writer, type, item);
    }
    writer.join();
    return;
  }
  for (const item of list) {
    writer.tag(field.number, wireType(type));
    writeScalar(writer, type, item);
  }
}

// Go always writes both the key and the value of an entry, whatever they are.
function writeMap(writer: BinaryWriter, field: DescField & { fieldKind: 'map' }, map: ReflectMap): void {
  const entries = [...map.entries()].sort(([a], [b]) => compareKeys(a, b));
  const valueType = field.mapKind === 'message' ? undefined : field.mapKind === 'enum' ? ScalarType.INT32 : field.scalar;
  for (const [key, value] of entries) {
    writer.tag(field.number, WireType.LengthDelimited).fork();
    writer.tag(1, wireType(field.mapKey));
    writeScalar(writer, field.mapKey, key);
    if (valueType === undefined) {
      writer.tag(2, WireType.LengthDelimited).fork();
      writeMessage(writer, value as ReflectMessage);
      writer.join();
    } else {
      writer.tag(2, wireType(valueType));
      writeScalar(writer, valueType, value);
    }
    writer.join();
  }
}

// Go's order (protobuf-go's appendMapDeterministic): false before true, numbers ascending, and
// strings by their bytes, which in UTF-8 is code point order.
function compareKeys(a: unknown, b: unknown): number {
  if (typeof a === 'string' && typeof b === 'string') {
    return compareCodePoints(a, b);
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return Number(a) - Number(b);
  }
  const x = BigInt(a as number | bigint);
  const y = BigInt(b as number | bigint);
  return x < y ? -1 : x > y ? 1 : 0;
}

// JavaScript compares UTF-16 code units, which puts U+E000 to U+FFFF after the code points above
// U+FFFF; Go doesn't.
function compareCodePoints(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length) {
    const x = a.codePointAt(i)!;
    const y = b.codePointAt(i)!;
    if (x !== y) {
      return x - y;
    }
    i += x > 0xffff ? 2 : 1;
  }
  return a.length - b.length;
}

const scalarType = (field: DescField & { fieldKind: 'scalar' | 'enum' }): ScalarType =>
  field.fieldKind === 'enum' ? ScalarType.INT32 : field.scalar;

function wireType(type: ScalarType): WireType {
  switch (type) {
    case ScalarType.STRING:
    case ScalarType.BYTES:
      return WireType.LengthDelimited;
    case ScalarType.DOUBLE:
    case ScalarType.FIXED64:
    case ScalarType.SFIXED64:
      return WireType.Bit64;
    case ScalarType.FLOAT:
    case ScalarType.FIXED32:
    case ScalarType.SFIXED32:
      return WireType.Bit32;
    default:
      return WireType.Varint;
  }
}

type Long = string | number | bigint;

function writeScalar(writer: BinaryWriter, type: ScalarType, value: unknown): void {
  switch (type) {
    case ScalarType.STRING:
      writer.string(value as string);
      break;
    case ScalarType.BOOL:
      writer.bool(value as boolean);
      break;
    case ScalarType.DOUBLE:
      writer.double(value as number);
      break;
    case ScalarType.FLOAT:
      writer.float(value as number);
      break;
    case ScalarType.INT32:
      writer.int32(value as number);
      break;
    case ScalarType.UINT32:
      writer.uint32(value as number);
      break;
    case ScalarType.SINT32:
      writer.sint32(value as number);
      break;
    case ScalarType.FIXED32:
      writer.fixed32(value as number);
      break;
    case ScalarType.SFIXED32:
      writer.sfixed32(value as number);
      break;
    case ScalarType.INT64:
      writer.int64(value as Long);
      break;
    case ScalarType.UINT64:
      writer.uint64(value as Long);
      break;
    case ScalarType.SINT64:
      writer.sint64(value as Long);
      break;
    case ScalarType.FIXED64:
      writer.fixed64(value as Long);
      break;
    case ScalarType.SFIXED64:
      writer.sfixed64(value as Long);
      break;
    case ScalarType.BYTES:
      writer.bytes(value as Uint8Array);
      break;
  }
}
