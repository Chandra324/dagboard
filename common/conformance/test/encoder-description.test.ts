import { describe, expect, it } from 'vitest';
import { canonicalNative } from '../src/encoder/description.ts';

describe('canonicalNative', () => {
  it('writes ints as decimal strings and -0 as "-0"', () => {
    expect(canonicalNative({ kind: 'int', value: 40 })).toEqual({ kind: 'int', value: '40' });
    expect(canonicalNative({ kind: 'int', value: '-007' })).toEqual({ kind: 'int', value: '-7' });
    expect(canonicalNative({ kind: 'list', dtype: 'float', values: [-0, '-0', 'NaN', 1.5, null] }))
      .toEqual({ kind: 'list', dtype: 'float', values: ['-0', '-0', 'NaN', 1.5, null] });
  });

  it("drops a time's trailing zeros and writes a zero offset as Z, but keeps other zones", () => {
    expect(canonicalNative({ kind: 'timestamp', value: '2024-01-02T03:04:05.500+00:00' })).toEqual({ kind: 'timestamp', value: '2024-01-02T03:04:05.5Z' });
    expect(canonicalNative({ kind: 'datetime', value: '2024-01-02T03:04:05.000000+02:00' })).toEqual({ kind: 'datetime', value: '2024-01-02T03:04:05+02:00' });
    expect(canonicalNative({ kind: 'timestamp', value: '2024-01-02T03:04:05' })).toEqual({ kind: 'timestamp', value: '2024-01-02T03:04:05' });
  });

  it('reads containers, index levels and maps', () => {
    const series = {
      kind: 'series',
      index: [{ name: 'k', dtype: 'string', values: ['a'] }, { range: 1 }],
      dtype: 'object',
      values: [{ kind: 'int', value: 1 }],
    };
    expect(canonicalNative(series)).toEqual({ ...series, values: [{ kind: 'int', value: '1' }] });
    expect(canonicalNative({ kind: 'multimap', dtype: 'int', items: [['a', [1, '2']]] })).toEqual({ kind: 'multimap', dtype: 'int', items: [['a', ['1', '2']]] });
    expect(canonicalNative({ kind: 'bytes', typeRef: 'text/plain', value: 'aGk' })).toEqual({ kind: 'bytes', typeRef: 'text/plain', value: 'aGk=' });
  });

  it.each([
    [{ kind: 'list', dtype: 'float', values: [1] }, null],
    [{ kind: 'list', dtype: 'decimal', values: [] }, '$.dtype: "decimal" isn\'t a dtype'],
    [{ kind: 'list', dtype: 'int', values: [1.5] }, "$.values[0]: 1.5 isn't an int"],
    [{ kind: 'series', index: [{ range: -1 }], dtype: 'int', values: [] }, '$.index[0].range: expected a size'],
    [{ kind: 'map', dtype: 'int', items: [[1, 2]] }, '$.items[0]: expected [key, value]'],
    [{ kind: 'float', value: null }, '$.value: a missing scalar is {"kind": "none"}'],
    [{ kind: 'float', value: 1, dtype: 'float' }, '$: unexpected key dtype'],
    [{ kind: 'date', value: '2024-01-02T00:00:00Z' }, '$.value: "2024-01-02T00:00:00Z" isn\'t a date'],
    [{ kind: 'set', values: [] }, "$: expected a scalar's description"],
  ])('checks %j', (x, error) => {
    if (error === null) {
      expect(() => canonicalNative(x)).not.toThrow();
    } else {
      expect(() => canonicalNative(x)).toThrow(error);
    }
  });
});
