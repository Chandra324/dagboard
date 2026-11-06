// A source's samples, as its dagboards/index.json lists them: only those whose dagboard it
// has, each once, and none from an index the app can't read.

import { describe, expect, it } from 'vitest';
import { zip } from '../../src/bundles/files.ts';
import { bundleSamples, readSamples } from '../../src/sources/samples.ts';

const encode = (text: string) => new TextEncoder().encode(text);
const all = () => true;

describe("a source's samples", () => {
  it("are its bundle's index's entries whose dagboards it has, in the index's order", () => {
    const index = { samples: [{ id: 'B', line: 'Second.' }, { id: 'Gone' }, { id: 'A/1', tags: ['x'] }] };
    const bundle = zip(new Map([
      ['dagboards/index.json', encode(JSON.stringify(index))], ['dagboards/B.dgb', encode('{}')], ['dagboards/A%2F1.dgb', encode('{}')],
    ]));
    expect(bundleSamples(bundle)).toEqual([{ id: 'B', line: 'Second.' }, { id: 'A/1', tags: ['x'] }]);
    expect(bundleSamples(zip(new Map([['dagboards/B.dgb', encode('{}')]])))).toEqual([]);
  });

  it("are none from an index that isn't JSON, or lists none", () => {
    for (const text of ['{', '[]', '{"samples": {}}', 'null', '"x"']) {
      expect(readSamples(encode(text), all), text).toEqual([]);
    }
    expect(readSamples(new Uint8Array([0xff, 0xfe]), all)).toEqual([]);
  });

  it("keep only an entry's fields of the types the index format gives them", () => {
    const index = { samples: [{ id: 'A', line: 1, tags: ['a', 2, null], credit: {}, licence: 'CC0', featured: 1, category: 'Finance' }, 'B', { id: 3 }] };
    expect(readSamples(encode(JSON.stringify(index)), all)).toEqual([{ id: 'A', tags: ['a'], licence: 'CC0' }]);
  });
});
