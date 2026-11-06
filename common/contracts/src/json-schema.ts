// A JSON Schema validator for the part of draft 2020-12 that widget manifests and widget values use:
// the rules a widget's settings and slots set on their values, and the schema of a
// widget package's widget.json. It interprets a schema as it walks the value, so it generates no
// code: the single-user app's CSP has no 'unsafe-eval', which validators that compile schemas to
// functions, such as Ajv, need.

/** A JSON Schema: an object of keywords, or true or false. */
export type JsonSchema = boolean | { readonly [keyword: string]: unknown };

/** A JSON type, as the type keyword names it. */
export type JsonType = 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null';

/**
 * The rules a widget setting or slot sets on its value, as a JSON Schema of the keywords this
 * validator supports. errorMessage, as ajv-errors spells it, is the text a form shows instead of
 * the validator's own: one for any problem, or one per keyword of this schema.
 */
export interface ValueSchema {
  readonly type?: JsonType | readonly JsonType[];
  readonly enum?: readonly unknown[];
  readonly const?: unknown;
  readonly minLength?: number;
  readonly maxLength?: number;
  readonly pattern?: string;
  readonly format?: string;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly exclusiveMinimum?: number;
  readonly exclusiveMaximum?: number;
  readonly multipleOf?: number;
  readonly items?: ValueSchema | boolean;
  readonly prefixItems?: readonly (ValueSchema | boolean)[];
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly uniqueItems?: boolean;
  readonly properties?: { readonly [name: string]: ValueSchema | boolean };
  readonly required?: readonly string[];
  readonly additionalProperties?: ValueSchema | boolean;
  readonly allOf?: readonly (ValueSchema | boolean)[];
  readonly anyOf?: readonly (ValueSchema | boolean)[];
  readonly oneOf?: readonly (ValueSchema | boolean)[];
  readonly not?: ValueSchema | boolean;
  readonly if?: ValueSchema | boolean;
  readonly then?: ValueSchema | boolean;
  readonly else?: ValueSchema | boolean;
  readonly title?: string;
  readonly description?: string;
  readonly errorMessage?: string | { readonly [keyword: string]: string };
}

/** One way a value fails a schema: where, as a JSON Pointer ('' for the value itself), and why. */
export interface SchemaProblem {
  path: string;
  /** The keyword that failed. */
  keyword: string;
  message: string;
}

/** The keywords that only describe a schema, which validation ignores. */
const annotations = [
  '$schema',
  '$id',
  '$comment',
  '$defs',
  'title',
  'description',
  'default',
  'examples',
  'deprecated',
  'readOnly',
  'writeOnly',
  'errorMessage',
];

/** The keywords this validator checks. */
const assertions = [
  '$ref',
  'type',
  'enum',
  'const',
  'minLength',
  'maxLength',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'uniqueItems',
  'properties',
  'required',
  'additionalProperties',
  'allOf',
  'anyOf',
  'oneOf',
  'not',
  'if',
  'then',
  'else',
];

/** Every keyword this validator knows. Any other is ignored, as JSON Schema ignores unknown keywords. */
export const supportedKeywords: readonly string[] = [...assertions, ...annotations];

/** The formats this validator checks. Others are annotations, as JSON Schema's default is. */
export const supportedFormats: readonly string[] = ['regex'];

type SchemaObject = { readonly [keyword: string]: unknown };

/**
 * The value as JSON holds it: a Date as its ISO string, an absent value as null, and an absent
 * property left out.
 */
function jsonValue(value: unknown): unknown {
  if (value === undefined || typeof value === 'function') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (Array.isArray(value)) return value.map(jsonValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      if (v !== undefined && typeof v !== 'function') out[key] = jsonValue(v);
    }
    return out;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  return value;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function typeOf(value: unknown): JsonType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value as JsonType;
}

function hasType(value: unknown, type: string): boolean {
  const actual = typeOf(value);
  return actual === type || (type === 'number' && actual === 'integer');
}

/** Whether two JSON values are equal, as enum, const and uniqueItems compare them. */
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => equal(v, b[i]))
    );
  }
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
    );
  }
  return false;
}

function pointer(path: string, key: string | number): string {
  return `${path}/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

const article = (type: string) =>
  type === 'null' ? type : /^[aeiou]/.test(type) ? `an ${type}` : `a ${type}`;

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

const show = (value: unknown) => JSON.stringify(value);

const patterns = new Map<string, RegExp | null>();

/** A pattern keyword's expression, compiled with the u flag as JSON Schema's are, or null if it can't be. */
function compile(pattern: string): RegExp | null {
  if (!patterns.has(pattern)) {
    try {
      patterns.set(pattern, new RegExp(pattern, 'u'));
    } catch {
      patterns.set(pattern, null);
    }
  }
  return patterns.get(pattern) ?? null;
}

/** The schema a local $ref names, such as #/$defs/slot. */
function resolve(root: JsonSchema, ref: string): JsonSchema {
  if (ref !== '#' && !ref.startsWith('#/')) {
    throw new Error(`$ref ${ref}: only references inside the schema, starting with #, are supported`);
  }
  let target: unknown = root;
  for (const part of ref.split('/').slice(1)) {
    const key = decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~');
    target = isObject(target) ? target[key] : undefined;
  }
  if (typeof target !== 'boolean' && !isObject(target)) throw new Error(`$ref ${ref}: not found`);
  return target;
}

class Validator {
  private readonly root: JsonSchema;

  constructor(root: JsonSchema) {
    this.root = root;
  }

  validate(schema: JsonSchema, value: unknown, path: string): SchemaProblem[] {
    if (schema === true) return [];
    if (schema === false) return [{ path, keyword: 'false', message: "Isn't allowed" }];
    const problems = this.keywords(schema, value, path);
    const custom = schema.errorMessage;
    if (problems.length === 0 || custom === undefined) return problems;
    if (typeof custom === 'string') return [{ path, keyword: 'errorMessage', message: custom }];
    if (!isObject(custom)) return problems;
    return problems.map((p) =>
      p.path === path && typeof custom[p.keyword] === 'string'
        ? { ...p, message: custom[p.keyword] as string }
        : p,
    );
  }

  private keywords(schema: SchemaObject, value: unknown, path: string): SchemaProblem[] {
    const problems: SchemaProblem[] = [];
    const fail = (keyword: string, message: string, at = path) =>
      problems.push({ path: at, keyword, message });

    if (typeof schema.$ref === 'string') {
      problems.push(...this.validate(resolve(this.root, schema.$ref), value, path));
    }

    if (schema.type !== undefined) {
      const types = (Array.isArray(schema.type) ? schema.type : [schema.type]) as string[];
      if (!types.some((t) => hasType(value, t))) {
        fail('type', `Must be ${types.map(article).join(' or ')}`);
        // The other keywords would only repeat that the value is of the wrong type.
        return problems;
      }
    }
    if (Array.isArray(schema.enum) && !schema.enum.some((v) => equal(v, value))) {
      fail('enum', `Must be one of ${schema.enum.map(show).join(', ')}`);
    }
    if ('const' in schema && !equal(schema.const, value)) {
      fail('const', `Must be ${show(schema.const)}`);
    }

    if (typeof value === 'string') this.string(schema, value, fail);
    if (typeof value === 'number') this.number(schema, value, fail);
    if (Array.isArray(value)) problems.push(...this.array(schema, value, path, fail));
    if (isObject(value)) problems.push(...this.object(schema, value, path, fail));

    for (const sub of (schema.allOf ?? []) as JsonSchema[]) {
      problems.push(...this.validate(sub, value, path));
    }
    if (Array.isArray(schema.anyOf)) {
      const matches = (schema.anyOf as JsonSchema[]).filter(
        (sub) => this.validate(sub, value, path).length === 0,
      );
      if (matches.length === 0) fail('anyOf', 'Must match one of the schemas in anyOf');
    }
    if (Array.isArray(schema.oneOf)) {
      const matches = (schema.oneOf as JsonSchema[]).filter(
        (sub) => this.validate(sub, value, path).length === 0,
      );
      if (matches.length === 0) fail('oneOf', 'Must match one of the schemas in oneOf');
      if (matches.length > 1) fail('oneOf', 'Must match only one of the schemas in oneOf');
    }
    if (schema.not !== undefined && this.validate(schema.not as JsonSchema, value, path).length === 0) {
      fail('not', "Isn't allowed");
    }
    if (schema.if !== undefined) {
      const branch =
        this.validate(schema.if as JsonSchema, value, path).length === 0 ? schema.then : schema.else;
      if (branch !== undefined) problems.push(...this.validate(branch as JsonSchema, value, path));
    }
    return problems;
  }

  private string(
    schema: SchemaObject,
    value: string,
    fail: (keyword: string, message: string) => void,
  ): void {
    const length = [...value].length;
    if (typeof schema.minLength === 'number' && length < schema.minLength) {
      fail('minLength', `Must be at least ${plural(schema.minLength, 'character')}`);
    }
    if (typeof schema.maxLength === 'number' && length > schema.maxLength) {
      fail('maxLength', `Must be at most ${plural(schema.maxLength, 'character')}`);
    }
    if (typeof schema.pattern === 'string') {
      const pattern = compile(schema.pattern);
      if (!pattern) fail('pattern', `The schema's pattern ${schema.pattern} isn't a regular expression`);
      else if (!pattern.test(value)) fail('pattern', `Must match the pattern ${schema.pattern}`);
    }
    if (schema.format === 'regex') {
      try {
        // Without flags, as the widgets compile the expressions they're given.
        new RegExp(value);
      } catch {
        fail('format', 'Must be a regular expression');
      }
    }
  }

  private number(
    schema: SchemaObject,
    value: number,
    fail: (keyword: string, message: string) => void,
  ): void {
    const bound = (keyword: string) =>
      typeof schema[keyword] === 'number' ? schema[keyword] : undefined;
    const minimum = bound('minimum');
    const maximum = bound('maximum');
    const exclusiveMinimum = bound('exclusiveMinimum');
    const exclusiveMaximum = bound('exclusiveMaximum');
    const multipleOf = bound('multipleOf');
    if (minimum !== undefined && value < minimum) fail('minimum', `Must be at least ${minimum}`);
    if (maximum !== undefined && value > maximum) fail('maximum', `Must be at most ${maximum}`);
    if (exclusiveMinimum !== undefined && value <= exclusiveMinimum) {
      fail('exclusiveMinimum', `Must be more than ${exclusiveMinimum}`);
    }
    if (exclusiveMaximum !== undefined && value >= exclusiveMaximum) {
      fail('exclusiveMaximum', `Must be less than ${exclusiveMaximum}`);
    }
    if (multipleOf !== undefined) {
      const quotient = value / multipleOf;
      if (Math.abs(quotient - Math.round(quotient)) > 1e-9) {
        fail('multipleOf', `Must be a multiple of ${multipleOf}`);
      }
    }
  }

  private array(
    schema: SchemaObject,
    value: unknown[],
    path: string,
    fail: (keyword: string, message: string) => void,
  ): SchemaProblem[] {
    const problems: SchemaProblem[] = [];
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
      fail('minItems', `Must have at least ${plural(schema.minItems, 'item')}`);
    }
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) {
      fail('maxItems', `Must have at most ${plural(schema.maxItems, 'item')}`);
    }
    if (
      schema.uniqueItems === true &&
      value.some((v, i) => value.slice(0, i).some((w) => equal(v, w)))
    ) {
      fail('uniqueItems', 'Must not have the same item twice');
    }
    const prefix = (Array.isArray(schema.prefixItems) ? schema.prefixItems : []) as JsonSchema[];
    value.forEach((item, i) => {
      const sub = i < prefix.length ? prefix[i] : (schema.items as JsonSchema | undefined);
      if (sub !== undefined) problems.push(...this.validate(sub, item, pointer(path, i)));
    });
    return problems;
  }

  private object(
    schema: SchemaObject,
    value: Record<string, unknown>,
    path: string,
    fail: (keyword: string, message: string) => void,
  ): SchemaProblem[] {
    const problems: SchemaProblem[] = [];
    const properties = (isObject(schema.properties) ? schema.properties : {}) as Record<
      string,
      JsonSchema
    >;
    for (const name of (Array.isArray(schema.required) ? schema.required : []) as string[]) {
      if (!Object.hasOwn(value, name)) fail('required', `Must have the property ${show(name)}`);
    }
    for (const [name, v] of Object.entries(value)) {
      const sub = Object.hasOwn(properties, name)
        ? properties[name]
        : (schema.additionalProperties as JsonSchema | undefined);
      if (sub === false && !Object.hasOwn(properties, name)) {
        problems.push({
          path: pointer(path, name),
          keyword: 'additionalProperties',
          message: "Isn't a known property",
        });
      } else if (sub !== undefined) {
        problems.push(...this.validate(sub, v, pointer(path, name)));
      }
    }
    return problems;
  }
}

/**
 * Every way a value fails a schema, empty when it's valid. The value is checked as JSON holds it,
 * so a Date is its ISO string. A $ref must point inside the schema, such as #/$defs/slot.
 * @param schema the schema
 * @param value the value
 */
export function schemaProblems(schema: JsonSchema | ValueSchema, value: unknown): SchemaProblem[] {
  const root = schema as JsonSchema;
  return new Validator(root).validate(root, jsonValue(value), '');
}

/**
 * The first way a value fails a schema, as a form shows it, or undefined when it's valid.
 * @param schema the schema
 * @param value the value
 */
export function schemaError(schema: JsonSchema | ValueSchema, value: unknown): string | undefined {
  return schemaProblems(schema, value)[0]?.message;
}

/**
 * The problems as lines of text, each its path and message, such as `/widget/kind: Must be one of
 * "input", "visualization"`.
 * @param problems the problems
 */
export function formatProblems(problems: readonly SchemaProblem[]): string[] {
  return problems.map((p) => `${p.path || '/'}: ${p.message}`);
}
