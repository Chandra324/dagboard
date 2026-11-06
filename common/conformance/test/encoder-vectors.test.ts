import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkName, DEFAULT_ENCODER_VECTORS, knownFailuresFile, loadEncoderVectors, loadKnownFailures } from '../src/encoder/vectors.ts';
import { fixturesDir } from './fake-target.ts';

const vectors = loadEncoderVectors();

const scalar = { name: 'int', about: 'an int', dataType: { scalar: 'INT' }, wire: { scalar: { int: 1 } }, native: { kind: 'int', value: 1 } };

describe('loadEncoderVectors', () => {
  it('reads every file, with ids from file and name, in canonical form', () => {
    expect(vectors.length).toBeGreaterThan(50);
    expect(new Set(vectors.map((v) => v.id.split('/')[0]))).toEqual(new Set(['arrays', 'dataframes', 'multimaps', 'scalars', 'series', 'timestamps']));
    expect(vectors.find((v) => v.id === 'scalars/int64-max')).toMatchObject({
      dataType: { scalar: 'INT' }, wire: { scalar: { int: '9223372036854775807' } }, native: { kind: 'int', value: '9223372036854775807' }, directions: ['decode', 'encode'],
    });
    expect(vectors.find((v) => v.id === 'scalars/int64-over-max')).toMatchObject({ directions: ['encode'] });
    expect(vectors.find((v) => v.id === 'timestamps/epoch')).toMatchObject({ directions: ['decode'] });
  });

  it('reads a folder of vectors', () => {
    const dir = fixturesDir({ 'b.json': [scalar], 'a.json': [{ ...scalar, only: 'encode' }], 'notes.txt': 'x' });
    expect(loadEncoderVectors(dir).map((v) => [v.id, v.directions])).toEqual([['a/int', ['encode']], ['b/int', ['decode', 'encode']]]);
  });

  it.each([
    [{ x: scalar }, 'v.json: expected a list of vectors'],
    [[{ ...scalar, name: 'Int' }], 'v.json[0]: a vector needs a name in kebab-case'],
    [[scalar, scalar], 'v/int: two vectors have this name'],
    [[{ ...scalar, expected: 1 }], 'v/int: unexpected keys expected'],
    [[{ ...scalar, about: '' }], 'v/int: about must say what the vector pins'],
    [[{ ...scalar, only: 'both' }], 'v/int: only must be "decode" or "encode"'],
    [[{ ...scalar, wire: undefined, only: 'decode' }], "v/int: a vector without a wire value checks that encoding fails, so it can't be decode-only"],
    [[{ ...scalar, dataType: { scalar: 'LONG' } }], 'v/int: dataType: $.scalar: "LONG" isn\'t a ScalarType'],
    [[{ ...scalar, wire: { scalar: { long: 1 } } }], 'v/int: wire: $.scalar.long: Scalar has no field long'],
    [[{ ...scalar, native: { kind: 'int', value: 1.5 } }], "v/int: native: $.value: 1.5 isn't an int"],
  ])('rejects %j', (list, error) => {
    expect(() => loadEncoderVectors(fixturesDir({ 'v.json': list }))).toThrow(error);
  });
});

describe('loadKnownFailures', () => {
  const known = (entries: unknown) => {
    const file = join(fixturesDir({}), 'bridge.json');
    writeFileSync(file, JSON.stringify(entries));
    return loadKnownFailures(file, vectors);
  };

  it("maps each check to its issue, and reads a missing file as none", () => {
    expect(known({ 'scalars/int': { encode: '#1', decode: '#22' } })).toEqual(new Map([['scalars/int encode', '#1'], ['scalars/int decode', '#22']]));
    expect(loadKnownFailures('/no/such/known.json', vectors)).toEqual(new Map());
  });

  it.each([
    [[], 'expected an object of vector ids'],
    [{ 'scalars/nope': { encode: '#1' } }, 'no vector scalars/nope'],
    [{ 'scalars/int': '#1' }, 'scalars/int: expected {"decode": "#N", "encode": "#N"}'],
    [{ 'scalars/int64-over-max': { decode: '#1' } }, 'scalars/int64-over-max has no decode check'],
    [{ 'scalars/int': { encode: '1' } }, 'scalars/int encode: expected the issue that tracks it, such as "#123"'],
  ])('rejects %j', (entries, error) => {
    expect(() => known(entries)).toThrow(error);
  });

  it("lists faasd-worker's known failures, each a check that exists", () => {
    const file = knownFailuresFile('faasd-worker');
    expect(file).toBe(join(DEFAULT_ENCODER_VECTORS, 'known', 'faasd-worker.json'));
    const failures = loadKnownFailures(file, vectors);
    const checks = new Set(vectors.flatMap((v) => v.directions.map((d) => checkName(v.id, d))));
    expect([...failures.keys()].filter((name) => !checks.has(name))).toEqual([]);
  });
});
