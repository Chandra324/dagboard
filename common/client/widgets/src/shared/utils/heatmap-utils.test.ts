import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import chroma from 'chroma-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as colorsUtil from './colors-util.ts';
import {
  cellLabelColors,
  cellLabelFont,
  cellLabelSize,
  computeHeatmapColorsByIndex,
  parseHeatmapSpecs,
  resolveHeatmapSpecs,
  type HeatmapColSpec,
  type HeatmapIndexSpec,
} from './heatmap-utils.ts';

// Dummy table for testing
const table: TableType = [
  { name: 'A', type: 'int', isIndex: false, values: [1, 2, 3] },
  { name: 'B', type: 'float', isIndex: false, values: [4.5, 5.5, 6.5] },
  { name: 'C', type: 'str', isIndex: false, values: ['x', 'y', 'z'] },
];

// Simple color stops, but we'll spy on getHeatmapColor
const lowMidHigh: [string, string, string] = ['#000', '#777', '#fff'];

// A number's stand-in color, a gray whose channels are the number, so that the colors a column
// gets say which numbers it was colored from
const standIn = (n: number | null) => (n === null ? undefined : chroma(n, n, n));

describe('parseHeatmapSpecs', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('handles wildcard *', () => {
    const specs = parseHeatmapSpecs(['*'], table);
    expect(specs).toEqual<HeatmapColSpec[]>([
      { targetCol: 'A', valueCol: 'A' },
      { targetCol: 'B', valueCol: 'B' },
    ]);
  });

  it('parses simple and colon entries', () => {
    const raw = ['A', 'B:C', ':C', 'C:'];
    const specs = parseHeatmapSpecs(raw, table);
    expect(specs).toEqual<HeatmapColSpec[]>([
      { targetCol: 'A', valueCol: 'A' },
      { targetCol: 'B', valueCol: 'C' },
      { targetCol: '', valueCol: 'C' },
      { targetCol: 'C', valueCol: '' },
    ]);
  });

  it('treats empty string as valid column reference', () => {
    const specs = parseHeatmapSpecs([''], table);
    expect(specs).toEqual<HeatmapColSpec[]>([{ targetCol: '', valueCol: '' }]);
  });

  it("takes an entry that is a column's whole name as that column, colon or not", () => {
    const times: TableType = [
      { name: '09:30', type: 'float', values: [1] },
      { name: '10:30', type: 'float', values: [2] },
    ];
    const specs = parseHeatmapSpecs(['09:30', '10:30:09:30'], times);
    expect(specs).toEqual<HeatmapColSpec[]>([
      { targetCol: '09:30', valueCol: '09:30' },
      { targetCol: '10', valueCol: '30' },
    ]);
    expect(resolveHeatmapSpecs(specs.slice(0, 1), times)).toEqual([
      { tIdx: 0, vIdx: 0 },
    ]);
  });

  it('overrides duplicates', () => {
    const specs = parseHeatmapSpecs(['A', 'A:B'], table);
    expect(specs).toEqual<HeatmapColSpec[]>([
      { targetCol: 'A', valueCol: 'B' },
    ]);
    expect(warnSpy).toHaveBeenCalledWith(
      'Heatmap setting for “A” is overridden by “A:B”.'
    );
  });
});

describe('resolveHeatmapSpecs', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('resolves by name and numeric index', () => {
    const specs: HeatmapColSpec[] = [
      { targetCol: 'A', valueCol: 'B' },
      { targetCol: '1', valueCol: '0' },
    ];
    const idx = resolveHeatmapSpecs(specs, table);
    expect(idx).toEqual<HeatmapIndexSpec[]>([
      { tIdx: 0, vIdx: 1 },
      { tIdx: 1, vIdx: 0 },
    ]);
  });

  it('skips unresolved or non-numeric value cols', () => {
    const specs: HeatmapColSpec[] = [
      { targetCol: 'X', valueCol: 'A' }, // missing target X
      { targetCol: 'A', valueCol: 'C' }, // C is non-numeric
      { targetCol: 'B', valueCol: '99' }, // index 99 out-of-range
    ];
    const idx = resolveHeatmapSpecs(specs, table);
    expect(idx).toEqual([]);
    expect(warnSpy).toHaveBeenCalledTimes(3);
  });
});

describe('computeHeatmapColorsByIndex', () => {
  it('computes per-column colors when tableWide=false', () => {
    const idxSpecs: HeatmapIndexSpec[] = [
      { tIdx: 0, vIdx: 1 }, // use column B values
      { tIdx: 1, vIdx: 0 }, // use column A values
    ];

    // spy getHeatmapColor to give each number its stand-in color
    const colorSpy = vi
      .spyOn(colorsUtil, 'getHeatmapColor')
      .mockImplementation((nums) => nums.map(standIn));

    const map = computeHeatmapColorsByIndex(idxSpecs, table, lowMidHigh, false);
    expect(map[0]).toEqual([4.5, 5.5, 6.5].map(standIn));
    expect(map[1]).toEqual([1, 2, 3].map(standIn));
    expect(colorSpy).toHaveBeenCalledTimes(2);
  });

  it('computes table-wide colors when tableWide=true', () => {
    const idxSpecs: HeatmapIndexSpec[] = [
      { tIdx: 0, vIdx: 1 }, // B
      { tIdx: 1, vIdx: 0 }, // A
    ];

    // spy getHeatmapColor to give each of the flattened values its stand-in color
    const colorSpy = vi
      .spyOn(colorsUtil, 'getHeatmapColor')
      .mockImplementation((nums) => nums.map(standIn));

    const map = computeHeatmapColorsByIndex(idxSpecs, table, lowMidHigh, true);
    // flattened order: B-values then A-values
    // so map[0] (target 0) = first 3 elements
    expect(map[0]).toEqual([4.5, 5.5, 6.5].map(standIn));
    // map[1] = next 3
    expect(map[1]).toEqual([1, 2, 3].map(standIn));
    expect(colorSpy).toHaveBeenCalledOnce();
  });
});

describe('a heatmap over a column with NaN', () => {
  it("colors the table-wide scale's other cells, and leaves the NaN uncolored", () => {
    // The real colors, not the spies above
    vi.restoreAllMocks();
    // A float column holds NaN as the text protobuf JSON writes
    const withNaN: TableType = [
      { name: 'P', type: 'float', isIndex: false, values: [-2, 'NaN' as unknown as number] },
      { name: 'Q', type: 'float', isIndex: false, values: [0, 2] },
    ];
    const map = computeHeatmapColorsByIndex(
      [
        { tIdx: 0, vIdx: 0 },
        { tIdx: 1, vIdx: 1 },
      ],
      withNaN,
      ['#000', '#777', '#fff'],
      true
    );
    expect(map[0]!.map((color) => color?.hex())).toEqual(['#000000', undefined]);
    expect(map[1]!.map((color) => color?.hex())).toEqual(['#777777', '#ffffff']);
  });
});

describe("a heatmap's cell labels", () => {
  it("are in the app's font at weight 500, with tabular figures", () => {
    expect(cellLabelFont('Geist')).toEqual({
      fontFamily: 'Geist',
      fontWeight: 500,
      fontVariantNumeric: 'tabular-nums',
    });
  });

  it('take 12px where the cells have room, 10px where only that fits, and hide below', () => {
    // The widest label is 24px wide at 12px, and 20px at 10px; a cell keeps 4px around it
    expect(cellLabelSize({ width: 60, height: 30 }, 24)).toBe(12);
    expect(cellLabelSize({ width: 30, height: 30 }, 24)).toBe(10);
    expect(cellLabelSize({ width: 60, height: 19 }, 24)).toBe(10);
    // Under 18px tall, or narrower than the widest value
    expect(cellLabelSize({ width: 60, height: 17 }, 24)).toBeUndefined();
    expect(cellLabelSize({ width: 27, height: 30 }, 24)).toBeUndefined();
  });

  it("are the scheme's dark text on a light cell, and white with the cell's color darkened as a contour on a dark one, in either scheme", () => {
    const light = { text: '#2e2e2e', background: '#ffffff' };
    const dark = { text: '#ffffff', background: '#25262b' };
    expect(cellLabelColors('#ffffff', light)).toEqual({ color: '#2e2e2e' });
    expect(cellLabelColors('#f4cccc', light)).toEqual({ color: '#2e2e2e' });
    expect(cellLabelColors('#8b0000', light)).toEqual({
      color: '#ffffff',
      contour: '#682121',
    });
    expect(cellLabelColors('rgba(139,0,0,1)', light)).toEqual({
      color: '#ffffff',
      contour: '#682121',
    });
    // A mid-tone cell takes white
    expect(cellLabelColors('#c06060', light).color).toBe('#ffffff');
    expect(cellLabelColors('#f4cccc', dark)).toEqual({ color: '#25262b' });
    expect(cellLabelColors('#8b0000', dark)).toEqual({
      color: '#ffffff',
      contour: '#661b1e',
    });
    // A color that isn't one takes the text's
    expect(cellLabelColors('nonsense', dark)).toEqual({ color: '#ffffff' });
  });
});
