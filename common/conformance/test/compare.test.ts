import { describe, expect, it } from 'vitest';
import { canonical, errorDifferences, jqCompare, normalize, responseDifferences } from '../src/compare.ts';

describe('normalize', () => {
  it('drops mtimeUtc and computationUuid at any depth', () => {
    expect(normalize({ mtimeUtc: '1', a: [{ computationUuid: 'x', b: { mtimeUtc: '2', c: 1 } }] }))
      .toEqual({ a: [{ b: { c: 1 } }] });
  });

  it('sorts items lists by name and results lists by id', () => {
    expect(normalize({ items: [{ name: 'b' }, { name: 'a' }], results: [{ id: 2 }, { id: 1 }] }))
      .toEqual({ items: [{ name: 'a' }, { name: 'b' }], results: [{ id: 1 }, { id: 2 }] });
  });

  it('leaves lists alone unless every entry has the key', () => {
    const x = { items: [{ name: 'b' }, { value: 1 }], results: [{ id: 2 }, 3] };
    expect(normalize(x)).toEqual(x);
  });

  it('keeps unpopulated fields', () => {
    expect(normalize({ version: '', items: [], none: {}, n: 0, f: false })).toEqual({ f: false, items: [], n: 0, none: {}, version: '' });
    expect(responseDifferences({ version: '', name: 'x' }, { name: 'x' })).toEqual(['$.version: missing, expected ""']);
  });

  it('gives floats no tolerance, and tells -0 from 0', () => {
    expect(responseDifferences({ float: 0.1 }, { float: 0.10000000149011612 }))
      .toEqual(['$.float: got 0.10000000149011612, expected 0.1']);
    expect(responseDifferences({ float: 0 }, { float: -0 })).toEqual(['$.float: got -0, expected 0']);
  });

  it('keeps a __proto__ key as data', () => {
    expect(canonical(normalize(JSON.parse('{"__proto__": {"a": 1}}')))).toBe('{"__proto__":{"a":1}}');
  });
});

describe('jqCompare', () => {
  it('orders values as jq does', () => {
    const sorted = [null, false, true, -1, 2, '', 'a', 'b', [], [1], [1, 0], [2], {}, { a: 2 }, { a: 1, b: 1 }, { b: 1 }];
    expect([...sorted].reverse().sort(jqCompare)).toEqual(sorted);
  });

  it('compares strings by their UTF-8 bytes', () => {
    // JavaScript's < puts the emoji's surrogate pair first; UTF-8 doesn't
    expect(jqCompare('～', '\u{1f600}')).toBe(-1);
  });
});

describe('responseDifferences', () => {
  it('lists each difference with its path', () => {
    expect(responseDifferences(
      { a: 1, b: [1, 2], c: { 'x.y': true }, d: 'same' },
      { a: 2, b: [1], c: { 'x.y': false }, d: 'same', e: null },
    )).toEqual([
      '$.a: got 2, expected 1',
      '$.b: 1 items, expected 2',
      '$.c["x.y"]: got false, expected true',
      '$.e: not expected, got null',
    ]);
  });

  it('matches after normalisation', () => {
    expect(responseDifferences(
      { items: [{ name: 'a', value: 1 }, { name: 'b', value: 2 }], mtimeUtc: 'then' },
      { items: [{ name: 'b', value: 2 }, { name: 'a', value: 1 }], mtimeUtc: 'now' },
    )).toEqual([]);
  });
});

describe('errorDifferences', () => {
  it('compares codes and detail keys, not messages or detail values', () => {
    const expected = { code: 3, message: 'old text', details: [{ '@type': 'type.googleapis.com/google.rpc.BadRequest', fieldViolations: [] }] };
    expect(errorDifferences(expected, {
      code: 3, message: 'new text', details: [{ '@type': 'type.googleapis.com/google.rpc.BadRequest', fieldViolations: [{ field: 'x' }] }],
    })).toEqual([]);
    expect(errorDifferences(expected, { code: 5, message: 'old text', details: [] })).toEqual([
      '$.code: got 5, expected 3',
      '$.details: 0 items, expected 1',
    ]);
    expect(errorDifferences(expected, {
      code: 3, message: '', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'x' }],
    })).toHaveLength(2);
  });

  it('counts missing details as none', () => {
    expect(errorDifferences({ code: 5 }, { code: 5, message: 'x', details: [] })).toEqual([]);
  });
});
