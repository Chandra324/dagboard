// sos's hash (src/store/hash.ts): every object of a shared type that the shared mq-init fixtures
// save, and mq-init's one function, gets the hash and size sos recorded for it, and map entries
// are written in Go's order where protobuf-es's differs.

import { fromJson, toBinary } from '@bufbuild/protobuf';
import { base64Encode, BinaryReader, WireType } from '@bufbuild/protobuf/wire';
import { DEFAULT_FIXTURES, loadFixture, PUT_OBJECT, requestFiles } from '@microquant/conformance';
import { DagboardSchema } from '@microquant/contracts/shared/dagboard';
import { UserSettingsSchema } from '@microquant/contracts/shared/settings';
import { describe, expect, it } from 'vitest';
import { readAny, SHARED_TYPES } from '../../src/store/any.ts';
import { deterministicBinary, objectHash } from '../../src/store/hash.ts';

type Save = { object: { '@type': string } };
type Metadata = { hash: string; bytes: string };

describe('the hashes mq-init recorded', () => {
  const saves = requestFiles(DEFAULT_FIXTURES).map((file) => loadFixture(DEFAULT_FIXTURES, file))
    .filter((f) => f.method === PUT_OBJECT && f.response !== undefined && SHARED_TYPES.getMessage((f.request as Save).object['@type']));

  it('are those of the 21 saves of a shared type', () => {
    expect(saves.map(({ n }) => n)).toEqual([
      '27', '45', '46', '47', '48', '49', '50', '51', '52', '53', '62', '69', '76', '77', '78', '79', '80', '82', '85', '86', '87',
    ]);
  });

  for (const { n, request, response } of saves) {
    it(`${n}: ${(request as Save).object['@type']}`, async () => {
      const { typeUrl, value } = readAny((request as Save).object);
      const { hash, bytes } = response as Metadata;
      expect({ hash: base64Encode(await objectHash(typeUrl, value)), bytes: String(value.length) }).toEqual({ hash, bytes });
    });
  }

  // mq-init saves one function, in fixture 100, which isn't a shared fixture, since it saves it as
  // another user: its object, and the hash and size sos recorded
  it('100: mq.faasd.FunctionInfo', async () => {
    const { typeUrl, value } = readAny({
      '@type': 'mq.faasd.FunctionInfo',
      code: 'def handle(x: float) -> float:\n    """Doubles x"""\n    return 2 * x\n',
      metadata: {
        inputs: [{ name: 'x', spec: { dataType: { scalar: 'FLOAT' } } }],
        outputs: [{ name: '', dataType: { scalar: 'FLOAT' } }],
        doc: 'Doubles x',
        runtimeEnvId: { org: 'test', bucket: 'shared', name: 'examples' },
      },
    });
    expect({ hash: base64Encode(await objectHash(typeUrl, value)), bytes: String(value.length) })
      .toEqual({ hash: 'uffYcNmSN7QHa7DDMyH0JlRdWupEm4ioeggik6h9k0U=', bytes: '126' });
  });
});

describe('map entries', () => {
  it('are sorted by key as Go sorts strings, by their UTF-8 bytes', () => {
    const keys = ['b', '10', '9', 'a', 'é', '\u{e000}', '\u{1f600}'];
    const settings = fromJson(UserSettingsSchema, { siteAppearance: { styles: Object.fromEntries(keys.map((k) => [k, 1])) } });
    const order = (bytes: Uint8Array) => fields(fields(fields(bytes, 1)[0], 15)[0], 1).map((entry) => new TextDecoder().decode(fields(entry, 1)[0]));
    expect(order(deterministicBinary(UserSettingsSchema, settings))).toEqual(['10', '9', 'a', 'b', 'é', '\u{e000}', '\u{1f600}']);
    // protobuf-es puts the keys that look like array indices first
    expect(order(toBinary(UserSettingsSchema, settings))).toEqual(['9', '10', 'b', 'a', 'é', '\u{e000}', '\u{1f600}']);
  });

  it('are sorted by key as Go sorts numbers, negative ones first', () => {
    const dagboard = fromJson(DagboardSchema, { defaultValues: { '2': {}, '-1': {}, '10': {}, '0': {} } });
    const order = (bytes: Uint8Array) => fields(bytes, 40).map(int32Key);
    expect(order(deterministicBinary(DagboardSchema, dagboard))).toEqual([-1, 0, 2, 10]);
    expect(order(toBinary(DagboardSchema, dagboard))).toEqual([0, 2, 10, -1]);
  });

  it('give the same bytes as protobuf-es when it already has Go\'s order', () => {
    const dagboard = fromJson(DagboardSchema, { dag: { nodes: { '1': { widget: {} }, '2': { function: { functionId: 'f', timeoutMilliseconds: 5 } } } } });
    expect(deterministicBinary(DagboardSchema, dagboard)).toEqual(toBinary(DagboardSchema, dagboard));
  });
});

// The length-delimited values of field `no` in a message
function fields(bytes: Uint8Array, no: number): Uint8Array[] {
  const reader = new BinaryReader(bytes);
  const out: Uint8Array[] = [];
  while (reader.pos < reader.len) {
    const [fieldNo, wireType] = reader.tag();
    if (fieldNo === no && wireType === WireType.LengthDelimited) {
      out.push(reader.bytes());
    } else {
      reader.skip(wireType, fieldNo);
    }
  }
  return out;
}

// A map entry's int32 key, field 1
function int32Key(entry: Uint8Array): number {
  const reader = new BinaryReader(entry);
  const [fieldNo] = reader.tag();
  expect(fieldNo).toBe(1);
  return reader.int32();
}

describe('a wrapper', () => {
  it('is read from an Any\'s "value", as protojson writes it, as the git objects keep blobs', () => {
    const { value, json } = readAny({ '@type': 'google.protobuf.BytesValue', value: 'AAEC' });
    expect(value).toEqual(new Uint8Array([10, 3, 0, 1, 2]));
    expect(json).toEqual({ '@type': 'google.protobuf.BytesValue', value: 'AAEC' });
  });
});
