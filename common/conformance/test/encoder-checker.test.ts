import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { annotation, CHECKER_PRELUDE, checkerId, checkerSource } from '../src/encoder/checker.ts';
import { canonicalNative } from '../src/encoder/description.ts';
import { loadEncoderVectors } from '../src/encoder/vectors.ts';

const vectors = loadEncoderVectors();

describe('annotation', () => {
  it.each([
    [{ scalar: 'FLOAT' }, 'float'],
    [{ scalar: 'TIMESTAMP' }, 'pandas.Timestamp'],
    [{ scalar: 'EPOCH' }, "'epoch'"],
    [{ series: {} }, 'pandas.Series'],
    [{ series: { container: 'LIST' } }, 'list'],
    [{ series: { values: 'DATE', container: 'LIST' } }, 'list[datetime.date]'],
    [{ series: { container: 'NDARRAY' } }, 'numpy.ndarray'],
    [{ series: { index: ['STRING'], values: 'FLOAT' } }, 'list[float, list[str]]'],
    [{ series: { index: ['TIMESTAMP', 'STRING', 'STRING'], values: 'FLOAT', container: 'TIMESERIES' } }, 'list[float, list[pandas.Timestamp, str, str]]'],
    [{ multimap: {} }, 'dict'],
    [{ multimap: { values: 'FLOAT' } }, 'dict[str, float]'],
    [{ multimap: { values: 'INT', container: 'ORDEREDMAP' } }, 'collections.OrderedDict[str, int]'],
    [{ multimap: { values: 'FLOAT', container: 'MULTIMAP' } }, 'dict[str, list[float]]'],
    [{ dataframe: {} }, 'pandas.DataFrame'],
    [{ dataframe: { arrays: ['FLOAT', 'STRING'] } }, 'list[list[float, str]]'],
    [{ dataframe: { rowsIndex: ['STRING'], arrays: ['FLOAT'] } }, 'list[list[float], list[str]]'],
    [{ dataframe: { rowsIndex: ['STRING'], colsIndex: ['INT'], arrays: ['FLOAT'] } }, 'list[list[float], list[str], list[int]]'],
  ])('declares %j as %s', (dataType, expected) => {
    expect(annotation(dataType)).toBe(expected);
  });

  it.each([
    [{ scalar: 'UNKNOWN' }, 'the scalar type UNKNOWN'],
    [{ scalar: 'URL' }, 'the scalar type URL'],
    [{ none: {} }, '{"none":{}}'],
    [{ series: { values: 'FLOAT' } }, 'a SERIES without index types'],
    [{ series: { index: ['STRING'], container: 'LIST' } }, 'a LIST with index types'],
    [{ multimap: { values: 'FLOAT', container: 'ORDEREDMULTIMAP' } }, 'the container ORDEREDMULTIMAP'],
    [{ dataframe: { rowsIndex: ['STRING'] } }, 'a dataframe with index types but no column types'],
    [{ dataframe: { colsIndex: ['STRING'], arrays: ['FLOAT'] } }, 'a dataframe with columns index types but no rows index types'],
  ])("can't declare %j", (dataType, what) => {
    expect(() => annotation(dataType)).toThrow(`no Python annotation declares ${what}`);
  });

  it("has one for every vector's type", () => {
    for (const v of vectors) {
      expect(() => annotation(v.dataType), v.id).not.toThrow();
    }
  });
});

describe('checkerSource', () => {
  it('appends a handle() to the prelude', () => {
    expect(checkerSource('decode', { scalar: 'INT' })).toBe(`${CHECKER_PRELUDE.trimEnd()}\n\n\ndef handle(x: int) -> str:\n    return describe(x)\n`);
    expect(checkerSource('encode', { series: {} }).endsWith('\n\n\ndef handle(d: str) -> pandas.Series:\n    return build(d)\n')).toBe(true);
  });

  it('names each checker by its direction and source', () => {
    const id = checkerId('decode', { scalar: 'INT' });
    expect(id).toMatch(/^_private\/org\.test\.encoder_decode_[0-9a-f]{12}$/);
    expect(checkerId('decode', { scalar: 'INT' })).toBe(id);
    expect(checkerId('encode', { scalar: 'INT' })).not.toBe(id.replace('decode', 'encode'));
    expect(checkerId('decode', { scalar: 'FLOAT' })).not.toBe(id);
  });
});

// The checker's own round trip, build() then describe(), for every vector's native value. It
// needs a Python with numpy and pandas: $CONFORMANCE_PYTHON, else python3.
const python = process.env.CONFORMANCE_PYTHON || 'python3';
const hasPandas = spawnSync(python, ['-c', 'import numpy, pandas']).status === 0;

describe.skipIf(!hasPandas)('the checker, in Python', () => {
  it('builds every native value and describes it back the same', () => {
    const script = fileURLToPath(new URL('./checker-roundtrip.py', import.meta.url));
    const prelude = fileURLToPath(new URL('../src/encoder/checker.py', import.meta.url));
    const run = spawnSync(python, ['-I', script, prelude], { input: JSON.stringify(vectors.map((v) => v.native)), encoding: 'utf8' });
    expect(run.status, run.stderr).toBe(0);
    const answers = (JSON.parse(run.stdout) as { ok?: unknown; error?: string }[])
      .map((answer) => (answer.ok === undefined ? answer : { ok: canonicalNative(answer.ok) }));
    expect(Object.fromEntries(vectors.map((v, i) => [v.id, answers[i]]))).toEqual(Object.fromEntries(vectors.map((v) => [v.id, { ok: v.native }])));
  });
});
