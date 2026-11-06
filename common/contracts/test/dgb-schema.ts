// Generates dgb/dgb.schema.json, the JSON Schema of a dagboard file in format dgb/1, from
// the shared protos' descriptors: a closed schema for each message the dagboard holds, in the
// protojson that writeDgb() writes. dgb.test.ts checks that the committed file is what this
// generates, and writes it when run with UPDATE=1 (npm run build:dgb-schema).
import { type DescEnum, type DescField, type DescMessage, ScalarType } from '@bufbuild/protobuf';
import { DagboardSchema } from '../shared/ts/dagboard_pb.ts';
import { DGB_FORMAT } from '../src/dgb.ts';

type Schema = { [keyword: string]: unknown };

const INT64 = '^-?(0|[1-9][0-9]*)$';
const UINT64 = '^(0|[1-9][0-9]*)$';
const TIMESTAMP = '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]{3}|\\.[0-9]{6}|\\.[0-9]{9})?Z$';

function scalar(type: ScalarType): Schema {
  switch (type) {
    case ScalarType.INT32:
    case ScalarType.SINT32:
    case ScalarType.SFIXED32:
      return { type: 'integer', minimum: -2147483648, maximum: 2147483647 };
    case ScalarType.UINT32:
    case ScalarType.FIXED32:
      return { type: 'integer', minimum: 0, maximum: 4294967295 };
    case ScalarType.INT64:
    case ScalarType.SINT64:
    case ScalarType.SFIXED64:
      return { type: 'string', pattern: INT64 };
    case ScalarType.UINT64:
    case ScalarType.FIXED64:
      return { type: 'string', pattern: UINT64 };
    case ScalarType.FLOAT:
    case ScalarType.DOUBLE:
      return { anyOf: [{ type: 'number' }, { enum: ['NaN', 'Infinity', '-Infinity'] }] };
    case ScalarType.BOOL:
      return { type: 'boolean' };
    case ScalarType.STRING:
      return { type: 'string' };
    case ScalarType.BYTES:
      return { type: 'string', pattern: '^[A-Za-z0-9+/_-]*={0,2}$' };
  }
}

const enumeration = (desc: DescEnum): Schema => ({ enum: desc.values.map((v) => v.name) });

/** The well-known types' JSON, for those the dagboard's messages use. */
const wellKnown: Record<string, Schema> = {
  'google.protobuf.Struct': { type: 'object' },
  'google.protobuf.Value': {},
  'google.protobuf.ListValue': { type: 'array' },
  'google.protobuf.Empty': { type: 'object', additionalProperties: false },
  'google.protobuf.Timestamp': { type: 'string', pattern: TIMESTAMP },
};

/** The schema of the dagboard file, with a $defs entry for each message, by its full name. */
export function dgbSchema(): Schema {
  const defs: Record<string, Schema> = {};
  const ref = (desc: DescMessage): Schema => {
    if (!(desc.typeName in defs)) {
      defs[desc.typeName] = {};
      defs[desc.typeName] = message(desc);
    }
    return { $ref: `#/$defs/${desc.typeName}` };
  };

  const value = (field: DescField): Schema => {
    if (field.message) return ref(field.message);
    if (field.enum) return enumeration(field.enum);
    return scalar(field.scalar!);
  };

  const fieldSchema = (field: DescField): Schema => {
    if (field.fieldKind === 'list') return { type: 'array', items: value(field) };
    if (field.fieldKind === 'map') {
      const keys = field.mapKey === ScalarType.STRING ? 'strings' : 'decimal integers, as protojson writes them';
      return { type: 'object', description: `Map keys are ${keys}`, additionalProperties: value(field) };
    }
    return value(field);
  };

  function message(desc: DescMessage): Schema {
    const known = wellKnown[desc.typeName];
    if (known) return known;
    if (desc.typeName.startsWith('google.protobuf.')) {
      throw new Error(`no schema for the well-known type ${desc.typeName}: add it to wellKnown`);
    }
    const properties: Record<string, Schema> = {};
    for (const field of desc.fields) properties[field.jsonName] = fieldSchema(field);
    const schema: Schema = { type: 'object', properties, additionalProperties: false };
    // A oneof sets at most one of its members
    const pairs = desc.oneofs.flatMap((oneof) =>
      oneof.fields.flatMap((a, i) => oneof.fields.slice(i + 1).map((b) => ({ required: [a.jsonName, b.jsonName] }))),
    );
    if (pairs.length > 0) {
      const names = desc.oneofs.map((oneof) => oneof.fields.map((f) => f.jsonName).join(', '));
      schema.not = { anyOf: pairs };
      schema.errorMessage = { not: `Must set at most one of ${names.join('; and one of ')}` };
    }
    return schema;
  }

  const dagboard = ref(DagboardSchema);
  // A function node names its brick by a reference (src/dgb.ts)
  const functionNode = defs['mq.dag.FunctionNode'] as { properties: Record<string, Schema> };
  functionNode.properties.functionId = {
    type: 'string',
    minLength: 1,
    description:
      "The brick: <library>/<module.path>, with one / and no . in the library's name, or else a brick's full id, "
      + 'such as <org>.<bucket>/<environment>/<module.path>',
  };

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: `A dagboard file, format ${DGB_FORMAT}`,
    description:
      'A dagboard as readable, diffable JSON: its title and search metadata, and the mq.dagboard.Dagboard in protojson, '
      + 'with keys sorted, two-space indents, a final newline and no default-valued fields. Generated from the shared protos '
      + 'by common/contracts/test/dgb-schema.ts: never edit it by hand.',
    type: 'object',
    properties: {
      format: { const: DGB_FORMAT },
      title: { type: 'string', minLength: 1 },
      description: { type: 'string' },
      icon: { type: 'string' },
      tags: { type: 'array', items: { type: 'string' } },
      dagboard,
    },
    required: ['format', 'title', 'dagboard'],
    additionalProperties: false,
    $defs: Object.fromEntries(Object.entries(defs).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  };
}
