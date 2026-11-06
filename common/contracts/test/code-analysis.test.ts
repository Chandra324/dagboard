import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importCode } from '../src/ai.ts';
import { outputSchemaProblems, type Schema } from './schema-rules.ts';

// bridge-core's analysis of code to import writes results valid against code-analysis.json,
// which its own tests check with jsonschema. These check the schema's shape, and that it's the
// output of the import_code feature's analyze_code.
const ai = new URL('../ai/', import.meta.url);
const schema = JSON.parse(readFileSync(new URL('code-analysis.json', ai), 'utf8')) as Schema;
const index = JSON.parse(readFileSync(new URL('index.json', ai), 'utf8'));

/** Every subschema with properties, by where it is. */
function objects(s: unknown, path = 'root'): [string, Schema][] {
  if (!s || typeof s !== 'object') return [];
  const sub = s as Schema;
  const found: [string, Schema][] = sub.properties ? [[path, sub]] : [];
  for (const [name, p] of Object.entries((sub.properties ?? {}) as Record<string, unknown>)) {
    found.push(...objects(p, `${path}.${name}`));
  }
  for (const each of Array.isArray(sub.anyOf) ? sub.anyOf : []) found.push(...objects(each, path));
  return [...found, ...objects(sub.items, `${path}[]`)];
}

describe('the code analysis schema', () => {
  it('is a draft 2020-12 schema of an object', () => {
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(outputSchemaProblems(schema)).toEqual([]);
  });

  it('closes every object, and requires and describes every property', () => {
    const found = objects(schema);
    expect(found.map(([path]) => path)).toContain('root.steps[].magics[]');
    for (const [path, s] of found) {
      const properties = s.properties as Record<string, Schema>;
      expect(s.additionalProperties, path).toBe(false);
      expect([...(s.required as string[])].sort(), path).toEqual(Object.keys(properties).sort());
      for (const [name, p] of Object.entries(properties)) {
        expect(p.description, `${path}.${name}`).toEqual(expect.any(String));
      }
    }
  });

  it("is analyze_code's output schema, which the loader reads in place of its $ref", () => {
    expect(JSON.stringify(index)).not.toContain('code-analysis');
    const file = JSON.parse(readFileSync(new URL('operations/analyze_code.json', ai), 'utf8'));
    expect(file.outputSchema).toEqual({ $ref: '../code-analysis.json' });
    expect(importCode.operations.find((op) => op.name === 'analyze_code')?.outputSchema).toEqual(schema);
  });
});
