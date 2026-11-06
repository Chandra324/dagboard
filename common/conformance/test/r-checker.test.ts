import { describe, expect, it } from 'vitest';
import { checkerId, PYTHON_CHECKER } from '../src/encoder/checker.ts';
import { R_CHECKER, R_CHECKER_PRELUDE, rCheckerSource, rType } from '../src/encoder/r-checker.ts';
import { loadEncoderVectors } from '../src/encoder/vectors.ts';

// The R checker's describe() and build() run on every vector in the R bridge's own run, against
// webR (r-bridge-target.slow.test.ts).

const vectors = loadEncoderVectors();

describe('rType', () => {
  it.each([
    [{ scalar: 'FLOAT' }, 'numeric', 'scalar'],
    [{ scalar: 'TIMESTAMP' }, 'POSIXct', 'scalar'],
    [{ scalar: 'DATETIME' }, 'datetime', 'scalar'],
    [{ scalar: 'EPOCH' }, 'epoch', 'scalar'],
    [{ series: {} }, 'series', 'series'],
    [{ series: { container: 'LIST' } }, 'vector', 'list'],
    [{ series: { values: 'DATE', container: 'LIST' } }, 'vector(Date)', 'list'],
    [{ series: { container: 'NDARRAY' } }, 'array', 'ndarray'],
    [{ series: { index: ['STRING'], values: 'FLOAT' } }, 'series(numeric, index = character)', 'series'],
    [{ series: { index: ['TIMESTAMP', 'STRING'] } }, 'series(index = c(POSIXct, character))', 'series'],
    [{ series: { index: ['TIMESTAMP', 'STRING', 'STRING'], values: 'FLOAT', container: 'TIMESERIES' } }, 'timeseries(numeric)', 'series'],
    [{ multimap: {} }, 'map', 'map'],
    [{ multimap: { values: 'INT', container: 'ORDEREDMAP' } }, 'orderedmap(integer)', 'orderedmap'],
    [{ multimap: { values: 'FLOAT', container: 'MULTIMAP' } }, 'multimap(numeric)', 'multimap'],
    [{ multimap: { values: 'FLOAT', container: 'ORDEREDMULTIMAP' } }, 'pairs(numeric)', 'pairs'],
    [{ dataframe: {} }, 'data.frame', 'dataframe'],
    [{ dataframe: { rowsIndex: ['STRING'], colsIndex: ['INT'], arrays: ['FLOAT', 'STRING'] } },
      'data.frame(numeric, character, index = character, columns = integer)', 'dataframe'],
  ])('declares %j as %s', (dataType, tag, kind) => {
    expect(rType(dataType)).toMatchObject({ tag, kind });
  });

  it('names the scalar type a container declares, for describe()', () => {
    expect(rType({ series: { values: 'INT', container: 'LIST' } }).values).toBe('INT');
    expect(rType({ series: { container: 'LIST' } }).values).toBe('');
  });

  it.each([
    [{ scalar: 'UNKNOWN' }, 'the scalar type UNKNOWN'],
    [{ none: {} }, '{"none":{}}'],
    [{ series: { index: ['STRING'], container: 'LIST' } }, 'a LIST with index types'],
    [{ series: { index: ['STRING'], container: 'TIMESERIES' } }, 'a TIMESERIES indexed by ["STRING"]'],
  ])("can't declare %j", (dataType, what) => {
    expect(() => rType(dataType)).toThrow(`no R type declares ${what}`);
  });

  it("has one for every vector's type", () => {
    for (const v of vectors) {
      expect(() => rType(v.dataType), v.id).not.toThrow();
    }
  });
});

describe('rCheckerSource', () => {
  it('appends a handle() with roxygen tags to the prelude', () => {
    expect(rCheckerSource('decode', { series: { values: 'INT', container: 'LIST' } })).toBe(
      `${R_CHECKER_PRELUDE.trimEnd()}\n\n#' @param x vector(integer)\n#' @return character\nhandle <- function(x) describe(x, "list", "INT")\n`,
    );
    expect(rCheckerSource('encode', { dataframe: {} }).endsWith("\n\n#' @param d character\n#' @return data.frame\nhandle <- function(d) build(d)\n")).toBe(true);
  });

  it("names its bricks apart from Python's", () => {
    expect(checkerId('decode', { scalar: 'INT' }, R_CHECKER)).not.toBe(checkerId('decode', { scalar: 'INT' }, PYTHON_CHECKER));
  });
});
