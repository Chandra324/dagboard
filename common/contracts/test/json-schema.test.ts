import { describe, expect, it } from 'vitest';
import {
  formatProblems,
  type JsonSchema,
  schemaError,
  schemaProblems,
  supportedKeywords,
} from '../src/json-schema.ts';

const valid = (schema: JsonSchema, value: unknown) => schemaProblems(schema, value).length === 0;

describe('the JSON Schema validator', () => {
  it('takes true and empty schemas for anything, and false for nothing', () => {
    expect(valid(true, 'x')).toBe(true);
    expect(valid({}, { a: [1] })).toBe(true);
    expect(schemaProblems(false, 1)).toEqual([{ path: '', keyword: 'false', message: "Isn't allowed" }]);
  });

  it('checks types, with integers as numbers too', () => {
    expect(valid({ type: 'string' }, 'x')).toBe(true);
    expect(valid({ type: 'number' }, 2)).toBe(true);
    expect(valid({ type: 'integer' }, 2.5)).toBe(false);
    expect(valid({ type: ['string', 'null'] }, null)).toBe(true);
    expect(valid({ type: 'object' }, [])).toBe(false);
    expect(valid({ type: 'array' }, [])).toBe(true);
    expect(schemaError({ type: ['string', 'null'] }, 3)).toBe('Must be a string or null');
    expect(schemaError({ type: 'integer' }, 'x')).toBe('Must be an integer');
  });

  it('checks a value as JSON holds it', () => {
    const date = new Date('2026-10-19T12:00:00Z');
    expect(valid({ type: 'string', pattern: '^2026-10-19T' }, date)).toBe(true);
    expect(valid({ type: 'null' }, undefined)).toBe(true);
    expect(valid({ required: ['a'] }, { a: undefined })).toBe(false);
  });

  it('checks enum and const by value', () => {
    expect(valid({ enum: ['a', [1, { b: 2 }]] }, [1, { b: 2 }])).toBe(true);
    expect(schemaError({ enum: ['a', 'b'] }, 'c')).toBe('Must be one of "a", "b"');
    expect(valid({ const: { a: 1 } }, { a: 1 })).toBe(true);
    expect(schemaError({ const: 1 }, 2)).toBe('Must be 1');
  });

  it('checks strings', () => {
    expect(schemaError({ minLength: 1 }, '')).toBe('Must be at least 1 character');
    expect(schemaError({ maxLength: 2 }, 'abc')).toBe('Must be at most 2 characters');
    expect(valid({ minLength: 2 }, '😀😀')).toBe(true);
    expect(valid({ pattern: '\\{.*y.*\\}' }, '{point.y}')).toBe(true);
    expect(schemaError({ pattern: '^a$' }, 'b')).toBe('Must match the pattern ^a$');
    expect(schemaError({ pattern: '(' }, 'b')).toBe("The schema's pattern ( isn't a regular expression");
    // Keywords for other types skip a string.
    expect(valid({ minimum: 3, minItems: 2, required: ['a'] }, 'x')).toBe(true);
  });

  it('checks the regex format, and takes other formats as annotations', () => {
    expect(valid({ format: 'regex' }, '^(?<symbol>.*)\\.(?<field>.*)$')).toBe(true);
    expect(schemaError({ format: 'regex' }, '(')).toBe('Must be a regular expression');
    expect(valid({ format: 'email' }, 'not an email')).toBe(true);
  });

  it('checks numbers', () => {
    expect(schemaError({ minimum: 1 }, 0)).toBe('Must be at least 1');
    expect(schemaError({ maximum: 1 }, 2)).toBe('Must be at most 1');
    expect(schemaError({ exclusiveMinimum: 1 }, 1)).toBe('Must be more than 1');
    expect(schemaError({ exclusiveMaximum: 1 }, 1)).toBe('Must be less than 1');
    expect(valid({ multipleOf: 0.1 }, 0.3)).toBe(true);
    expect(schemaError({ multipleOf: 2 }, 3)).toBe('Must be a multiple of 2');
  });

  it('checks arrays and their items', () => {
    expect(schemaError({ minItems: 1 }, [])).toBe('Must have at least 1 item');
    expect(schemaError({ maxItems: 1 }, [1, 2])).toBe('Must have at most 1 item');
    expect(schemaError({ uniqueItems: true }, [{ a: 1 }, { a: 1 }])).toBe(
      'Must not have the same item twice',
    );
    expect(schemaProblems({ items: { type: 'string' } }, ['a', 2])).toEqual([
      { path: '/1', keyword: 'type', message: 'Must be a string' },
    ]);
    expect(valid({ prefixItems: [{ type: 'string' }], items: { type: 'number' } }, ['a', 1, 2])).toBe(
      true,
    );
    expect(valid({ prefixItems: [{ type: 'string' }], items: false }, ['a', 1])).toBe(false);
  });

  it('checks objects and their properties', () => {
    const schema = {
      type: 'object',
      properties: { 'a/b': { type: 'string' }, c: false },
      required: ['a/b'],
      additionalProperties: false,
    };
    expect(schemaProblems(schema, { 'a/b': 1, c: 1, d: 1 })).toEqual([
      { path: '/a~1b', keyword: 'type', message: 'Must be a string' },
      { path: '/c', keyword: 'false', message: "Isn't allowed" },
      { path: '/d', keyword: 'additionalProperties', message: "Isn't a known property" },
    ]);
    expect(schemaError(schema, {})).toBe('Must have the property "a/b"');
    expect(valid({ additionalProperties: { type: 'number' } }, { x: 1 })).toBe(true);
  });

  it('combines schemas', () => {
    expect(valid({ allOf: [{ minLength: 1 }, { maxLength: 2 }] }, 'abc')).toBe(false);
    expect(valid({ anyOf: [{ type: 'string' }, { type: 'number' }] }, 1)).toBe(true);
    expect(schemaError({ anyOf: [{ type: 'string' }] }, 1)).toBe('Must match one of the schemas in anyOf');
    expect(valid({ oneOf: [{ type: 'integer' }, { type: 'number' }] }, 1.5)).toBe(true);
    expect(schemaError({ oneOf: [{ type: 'integer' }, { type: 'number' }] }, 1)).toBe(
      'Must match only one of the schemas in oneOf',
    );
    expect(schemaError({ not: { type: 'null' } }, null)).toBe("Isn't allowed");
  });

  it('applies then or else as if decides', () => {
    const schema = {
      if: { properties: { kind: { const: 'v' } } },
      then: { required: ['layout'] },
      else: { properties: { layout: false } },
    };
    expect(schemaError(schema, { kind: 'v' })).toBe('Must have the property "layout"');
    expect(schemaProblems(schema, { kind: 'i', layout: {} })).toEqual([
      { path: '/layout', keyword: 'false', message: "Isn't allowed" },
    ]);
    expect(valid(schema, { kind: 'i' })).toBe(true);
  });

  it('follows references inside the schema', () => {
    const schema = {
      $defs: { name: { type: 'string' }, 'a~b': { type: 'number' } },
      properties: { name: { $ref: '#/$defs/name' }, n: { $ref: '#/$defs/a~0b' } },
    };
    expect(valid(schema, { name: 'x', n: 1 })).toBe(true);
    expect(schemaProblems(schema, { name: 1 })[0]?.path).toBe('/name');
    expect(() => schemaProblems({ $ref: 'https://example.com/s.json' }, 1)).toThrow(
      /only references inside/,
    );
    expect(() => schemaProblems({ $ref: '#/$defs/missing' }, 1)).toThrow(/not found/);
  });

  it('shows errorMessage instead of its own messages', () => {
    expect(schemaError({ type: 'string', pattern: '^a', errorMessage: 'Starts with a' }, 'b')).toBe(
      'Starts with a',
    );
    const perKeyword = {
      type: 'string',
      minLength: 1,
      pattern: 'y',
      errorMessage: { type: 'Required', minLength: 'Required' },
    };
    expect(schemaError(perKeyword, null)).toBe('Required');
    expect(schemaError(perKeyword, '')).toBe('Required');
    expect(schemaError(perKeyword, 'x')).toBe('Must match the pattern y');
    // A string replaces its subschemas' messages too, at its own path.
    expect(schemaProblems({ items: { type: 'string' }, errorMessage: 'Strings only' }, [1])).toEqual([
      { path: '', keyword: 'errorMessage', message: 'Strings only' },
    ]);
  });

  it('formats problems as lines', () => {
    expect(formatProblems(schemaProblems({ items: { type: 'string' }, minItems: 3 }, [1]))).toEqual([
      '/: Must have at least 3 items',
      '/0: Must be a string',
    ]);
  });

  it('names its keywords', () => {
    expect(supportedKeywords).toContain('$ref');
    expect(supportedKeywords).toContain('errorMessage');
    expect(supportedKeywords).not.toContain('unevaluatedProperties');
  });
});
