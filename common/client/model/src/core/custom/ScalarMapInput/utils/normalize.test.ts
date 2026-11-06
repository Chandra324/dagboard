import { describe, expect, test, vi } from 'vitest';

import type { ScalarMap } from '../../../../dashboards/types/LatestWidgetConfig.ts';
import { normalizeStringMap } from './normalize.ts';

describe('normalizeStringMap', () => {
  test('empty array returns empty ScalarMap', () => {
    const input: readonly string[] = [];
    const output = normalizeStringMap(input);
    expect(output).toEqual([]);
  });

  test('array of tuple-arrays is returned as-is', () => {
    const input: ScalarMap = [
      ['col1', 'fmt1'],
      ['col2', 'fmt2'],
    ];
    const output = normalizeStringMap(input);
    expect(output).toBe(input); // same reference
    expect(output).toEqual([
      ['col1', 'fmt1'],
      ['col2', 'fmt2'],
    ]);
  });

  test('array of JSON-stringified tuples parses correctly', () => {
    const tuple1 = JSON.stringify(['colA', 'fmtA']);
    const tuple2 = JSON.stringify(['colB', 'fmtB']);
    const input = [tuple1, tuple2];
    const output = normalizeStringMap(input);
    expect(output).toEqual<[string, string][]>([
      ['colA', 'fmtA'],
      ['colB', 'fmtB'],
    ]);
  });

  test('array of invalid JSON strings warns and returns []', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const input = ['not a tuple', 'still not'];
    const output = normalizeStringMap(input);
    expect(output).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  test('empty string returns empty ScalarMap', () => {
    expect(normalizeStringMap('')).toEqual([]);
    expect(normalizeStringMap('   ')).toEqual([]);
  });

  test('JSON object string parses to entries', () => {
    const obj = { foo: 'bar', baz: 'qux' };
    const input = JSON.stringify(obj);
    const output = normalizeStringMap(input);
    // order is by Object.entries, but we can sort to be safe
    expect(output.sort()).toEqual(Object.entries(obj).sort());
  });

  test('invalid JSON string warns and returns []', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const output = normalizeStringMap('{bad json');
    expect(output).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  test('object map converts to entries', () => {
    const input = { colX: 'fmtX', colY: 'fmtY' };
    const output = normalizeStringMap(input);
    expect(output.sort()).toEqual(Object.entries(input).sort());
  });

  test('non-object, non-array, non-string returns [] and warns', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // @ts-expect-error testing runtime invalid type
    const output = normalizeStringMap(123);
    expect(output).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
