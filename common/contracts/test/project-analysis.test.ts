import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importCode } from '../src/ai.ts';
import { outputSchemaProblems, type Schema } from './schema-rules.ts';

// bridge-core's overview of a project to import, uploaded as a zip, writes results
// valid against project-analysis.json, which its own tests check with jsonschema. These check the
// schema's shape, and that it's the output of the import_code feature's analyze_project.
const ai = new URL('../ai/', import.meta.url);
const schema = JSON.parse(readFileSync(new URL('project-analysis.json', ai), 'utf8')) as Schema;
const index = JSON.parse(readFileSync(new URL('index.json', ai), 'utf8'));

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

describe('the project analysis schema', () => {
  it('is a draft 2020-12 schema of an object', () => {
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(outputSchemaProblems(schema)).toEqual([]);
  });

  it('closes every object, and requires and describes every property', () => {
    const found = objects(schema);
    expect(found.map(([path]) => path)).toEqual(['root', 'root.source', 'root.files[]', 'root.requirements[]', 'root.skipped[]']);
    for (const [path, s] of found) {
      const properties = s.properties as Record<string, Schema>;
      expect(s.additionalProperties, path).toBe(false);
      expect([...(s.required as string[])].sort(), path).toEqual(Object.keys(properties).sort());
      for (const [name, p] of Object.entries(properties)) {
        expect(p.description, `${path}.${name}`).toEqual(expect.any(String));
      }
    }
  });

  it("is analyze_project's output schema, which the loader reads in place of its $ref", () => {
    expect(JSON.stringify(index)).not.toContain('project-analysis');
    const file = JSON.parse(readFileSync(new URL('operations/analyze_project.json', ai), 'utf8'));
    expect(file.outputSchema).toEqual({ $ref: '../project-analysis.json' });
    expect(importCode.operations.find((op) => op.name === 'analyze_project')?.outputSchema).toEqual(schema);
  });
});
