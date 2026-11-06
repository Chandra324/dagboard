import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { describe, expect, it } from 'vitest';

import {
  coordinatesOf,
  rangesOf,
  rangesWithin,
  selectedValuesOf,
} from './table-selection.ts';

const TABLE = [
  { name: 'day', type: 'int', isIndex: true, values: [1, 2, 3] },
  { name: 'a', type: 'float', values: [10, 20, 30] },
  { name: 'b', type: 'float', values: [100, 200, 300] },
] as TableType;

describe("a table widget's selection", () => {
  it('reads back the ranges its coordinates hold, and none from no coordinates', () => {
    const ranges = [{ startRow: 0, startCol: 1, endRow: 2, endCol: 2 }];
    expect(rangesOf(coordinatesOf(ranges))).toEqual(ranges);
    expect(rangesOf(undefined)).toEqual([]);
    expect(rangesOf([])).toEqual([]);
  });

  it('selects cells with their index, whole columns, or whole rows, by its mode', () => {
    const range = [{ startRow: 1, startCol: 2, endRow: 2, endCol: 2 }];
    expect(selectedValuesOf(TABLE, 'cell', range).map((c) => c.values)).toEqual([
      [2, 3],
      [200, 300],
    ]);
    expect(
      selectedValuesOf(TABLE, 'single-col', range).map((c) => c.values)
    ).toEqual([
      [1, 2, 3],
      [100, 200, 300],
    ]);
    expect(
      selectedValuesOf(TABLE, 'single-row', range).map((c) => c.values)
    ).toEqual([
      [2, 3],
      [20, 30],
      [200, 300],
    ]);
    expect(selectedValuesOf(TABLE, 'single-row', [])).toEqual([]);
  });

  it('keeps to the rows and columns a table has', () => {
    expect(
      rangesWithin(TABLE, [
        { startRow: 1, startCol: 0, endRow: 5, endCol: 9 },
        { startRow: 3, startCol: 0, endRow: 3, endCol: 0 },
        { startRow: 0, startCol: 3, endRow: 0, endCol: 3 },
      ])
    ).toEqual([{ startRow: 1, startCol: 0, endRow: 2, endCol: 2 }]);
  });
});
