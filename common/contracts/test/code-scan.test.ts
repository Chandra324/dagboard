import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { outputSchemaProblems, type Schema } from './schema-rules.ts';

// bridge-core's static checks of code from outside the workspace write results valid
// against code-scan.json, which its own tests check with jsonschema. These check the schema's shape.
const ai = new URL('../ai/', import.meta.url);
const schema = JSON.parse(readFileSync(new URL('code-scan.json', ai), 'utf8')) as Schema;

/** Every subschema with properties, by where it is. */
function objects(s: unknown, path = 'root'): [string, Schema][] {
  if (!s || typeof s !== 'object') return [];
  const sub = s as Schema;
  const found: [string, Schema][] = sub.properties ? [[path, sub]] : [];
  for (const [name, p] of Object.entries((sub.properties ?? {}) as Record<string, unknown>)) {
    found.push(...objects(p, `${path}.${name}`));
  }
  return [...found, ...objects(sub.items, `${path}[]`)];
}

describe('the code scan schema', () => {
  it('is a draft 2020-12 schema of an object', () => {
    expect(readFileSync(new URL('code-scan.json', ai), 'utf8')).toMatch(/\n$/);
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(outputSchemaProblems(schema)).toEqual([]);
  });

  it('closes every object, and requires and describes every property', () => {
    const found = objects(schema);
    expect(found.map(([path]) => path)).toEqual(['root', 'root.files[]', 'root.files[].findings[]']);
    for (const [path, s] of found) {
      const properties = s.properties as Record<string, Schema>;
      expect(s.additionalProperties, path).toBe(false);
      expect([...(s.required as string[])].sort(), path).toEqual(Object.keys(properties).sort());
      for (const [name, p] of Object.entries(properties)) {
        expect(p.description, `${path}.${name}`).toEqual(expect.any(String));
      }
    }
  });

  it('describes each rule', () => {
    const finding = objects(schema).find(([path]) => path === 'root.files[].findings[]')![1];
    const rule = (finding.properties as Record<string, Schema>).rule!;
    expect(rule.enum).toEqual(['network', 'browser', 'dynamic-code', 'system', 'unlisted-import', 'unreadable']);
    for (const name of rule.enum as string[]) expect(rule.description).toContain(`${name}:`);
  });
});
