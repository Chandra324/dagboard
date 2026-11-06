// A dagboard's picture, from made-up results: which chart it draws, and how it draws each
// kind of chart.

import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import type { ArrayJson, ValueJson } from '@microquant/contracts/shared/wire_types';
import { describe, expect, it } from 'vitest';
import { dagboardPreview } from './preview.ts';

/** A dagboard with one tab, whose one panel has these widgets, each at its row and column. */
function dagboard(...widgets: { id: number; subtype: string; row?: number; column?: number }[]): DagboardJson {
  return {
    tabs: [{
      name: 'Overview',
      outputPanels: [{
        visualizationWidgets: widgets.map(({ id, subtype, row = 0, column = 0 }) => ({
          widget: { id, widgetSubtype: subtype },
          layoutByLayoutmode: { 1: { row: 0, column: 0 }, 4: { row, column } },
        })),
      }],
    }],
  };
}

/** Results in which each widget node was given its value. */
const results = (inputs: Record<number, ValueJson>): DagResultsJson => ({
  results: Object.entries(inputs).map(([id, value]) => ({ id: Number(id), inputs: { items: [{ name: '', value }] } })),
});

const doubles = (...items: number[]): ArrayJson => ({ doubles: { items } });

/** A series over days, with one column, or one for each name. */
function series(columns: Record<string, number[]>): ValueJson {
  const names = Object.keys(columns);
  const rows = columns[names[0]!]!.length;
  const values = Array.from({ length: rows }, (_, i) => names.map((name) => columns[name]![i]!)).flat();
  return {
    series: {
      index: {
        dimensions: [
          { name: 'timestamp', size: rows, values: { timestamps: { items: Array.from({ length: rows }, (_, i) => `2025-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`) } } },
          ...(names.length > 1 ? [{ name: 'id', size: names.length, values: { strings: { items: names } } }] : []),
        ],
      },
      values: { doubles: { items: values } },
    },
  };
}

const count = (svg: string, element: string) => svg.split(`<${element} `).length - 1;

describe("a dagboard's picture", () => {
  it('is the first chart in the layout that has values, and none when no chart has', () => {
    const board = dagboard({ id: 3, subtype: 'Ag Grid' }, { id: 5, subtype: 'Bar Chart', row: 4 }, { id: 4, subtype: 'Line Chart', row: 0, column: 6 });
    const line = series({ '': [1, 2, 3] });
    expect(dagboardPreview(board, results({ 4: line, 5: series({ '': [1, 2] }) }))?.chart).toBe('lines');
    // A chart that got nothing is skipped
    expect(dagboardPreview(board, results({ 5: series({ '': [1, 2] }) }))?.chart).toBe('bars');
    expect(dagboardPreview(board, results({ 3: line }))).toBeUndefined();
    expect(dagboardPreview(dagboard(), results({}))).toBeUndefined();
  });

  it('is an SVG of 240 by 100, with no text', () => {
    const { svg } = dagboardPreview(dagboard({ id: 1, subtype: 'Line Chart' }), results({ 1: series({ '': [3, 1, 2] }) }))!;
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 100" fill="none">'
      + '<polyline points="8,10 120,90 232,50" stroke="#2F8F94" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>');
  });

  it("draws up to three of a series' columns, apart where a value is missing, sharing a scale when they're of like size", () => {
    const board = dagboard({ id: 1, subtype: 'Line Chart' });
    const { svg } = dagboardPreview(board, results({ 1: series({ a: [1, 2, NaN, 4], b: [2, 3, 4, 5], c: [1, 1, 1, 1], d: [9, 9, 9, 9] }) }))!;
    // a in two runs, b and c, and not d
    expect(count(svg, 'polyline')).toBe(4);
    expect(svg).toContain('stroke="#5D7CC4"');
    expect(svg).toContain('<polyline points="8,90 82.7,70" stroke="#2F8F94"');
    expect(svg).toContain('<polyline points="232,30" stroke="#2F8F94"');
    // Of unlike sizes, each fills the height
    const apart = dagboardPreview(board, results({ 1: series({ big: [1000, 2000], small: [1, 2] }) }))!.svg;
    expect(apart).toContain('points="8,90 232,10" stroke="#2F8F94"');
    expect(apart).toContain('points="8,90 232,10" stroke="#D9822B"');
  });

  it('draws at most 60 points a line, the means of the values', () => {
    const { svg } = dagboardPreview(dagboard({ id: 1, subtype: 'Line Chart' }), results({ 1: series({ '': Array.from({ length: 600 }, (_, i) => i) }) }))!;
    expect(svg.match(/points="([^"]+)"/)![1]!.split(' ')).toHaveLength(60);
  });

  it("draws a price's candles, teal up and amber down, or its lines without open, high, low and close", () => {
    const board = dagboard({ id: 1, subtype: 'Stock Chart' });
    const price = { 'SIM.open': [1, 4], 'SIM.high': [3, 5], 'SIM.low': [1, 1], 'SIM.close': [2, 2] };
    const { chart, svg } = dagboardPreview(board, results({ 1: series(price) }))!;
    expect(chart).toBe('candles');
    expect(count(svg, 'line')).toBe(2);
    expect(svg).toMatch(/<rect [^>]*fill="#2F8F94"\/><line [^>]*><rect [^>]*fill="#D9822B"\/>/);
    expect(dagboardPreview(board, results({ 1: series({ close: [1, 2] }) }))?.chart).toBe('lines');
  });

  it("draws a bar chart's bars from zero, and a histogram's counts", () => {
    const bars = dagboardPreview(dagboard({ id: 1, subtype: 'Bar Chart' }), results({ 1: series({ '': [2, -1, 3] }) }))!;
    expect(bars.chart).toBe('bars');
    expect(count(bars.svg, 'rect')).toBe(3);
    expect(bars.svg).toContain('fill="#D9822B"');
    const histogram = dagboardPreview(dagboard({ id: 1, subtype: 'Histogram' }), results({ 1: series({ '': Array.from({ length: 100 }, (_, i) => i % 7) }) }))!;
    expect(count(histogram.svg, 'rect')).toBe(12);
  });

  it("draws a histogram of a long series, past the arguments a call can take", () => {
    const long = dagboardPreview(dagboard({ id: 1, subtype: 'Histogram' }), results({ 1: series({ '': Array.from({ length: 300_000 }, (_, i) => i % 7) }) }))!;
    expect(long.chart).toBe('bars');
    expect(count(long.svg, 'rect')).toBe(12);
  });

  it("draws a heatmap's cells, at most 12 by 6, darker for more", () => {
    const columns = Array.from({ length: 20 }, (_, c) => doubles(...Array.from({ length: 10 }, (_, r) => c * r)));
    const { chart, svg } = dagboardPreview(dagboard({ id: 1, subtype: 'Heatmap' }), results({ 1: { dataframe: { arrays: columns } } }))!;
    expect(chart).toBe('heatmap');
    expect(count(svg, 'rect')).toBe(72);
    expect(svg).toContain('fill-opacity="0.2"');
    expect(svg).toContain('fill-opacity="0.9"');
  });

  it("draws a regression chart's points, Y against each of X's series by time, at most 80", () => {
    const board = dagboard({ id: 1, subtype: 'Regression Chart' });
    // Two groups' X values, the a's at days 1 and 3 and the b's at day 2, against Y on each day but the fourth
    const groups = series({ a: [1, NaN, 3, 4], b: [NaN, 2, NaN, NaN] });
    const regression = (x: ValueJson, y: ValueJson): DagResultsJson => ({
      results: [{ id: 1, inputs: { items: [{ name: 'Y', value: y }, { name: 'X', value: x }] } }],
    });
    const { chart, svg } = dagboardPreview(board, regression(groups, series({ '': [10, 20, 30, NaN] })))!;
    expect(chart).toBe('points');
    expect(svg).toContain('<circle cx="8" cy="90" r="2.6" fill="#2F8F94"/><circle cx="232" cy="10" r="2.6" fill="#2F8F94"/>'
      + '<circle cx="120" cy="50" r="2.6" fill="#D9822B"/>');
    expect(count(svg, 'circle')).toBe(3);
    const many = Array.from({ length: 300 }, (_, i) => i);
    const spread = dagboardPreview(board, regression(series({ '': many }), series({ '': many })))!.svg;
    expect(count(spread, 'circle')).toBeLessThanOrEqual(80);
    expect(count(spread, 'circle')).toBeGreaterThan(70);
    expect(dagboardPreview(board, regression(groups, series({ '': [NaN, NaN, NaN, NaN] })))).toBeUndefined();
  });

  it("draws a sunburst's rings, by its rows' first label and then their second, from its first float column", () => {
    const frame: ValueJson = {
      dataframe: {
        rowsIndex: {
          dimensions: [
            { name: 'manager', size: 2, values: { strings: { items: ['Smith', 'Johnson'] } } },
            { name: 'strategy', size: 2, values: { strings: { items: ['Equities', 'Growth'] } } },
          ],
        },
        colsIndex: { dimensions: [{ size: 2, values: { strings: { items: ['quantity', 'market_value'] } } }] },
        arrays: [{ ints: { items: ['9', '9', '9', '9'] } }, doubles(1, 1, 2, 0)],
      },
    };
    const { chart, svg } = dagboardPreview(dagboard({ id: 1, subtype: 'Sunburst Chart' }), results({ 1: frame }))!;
    expect(chart).toBe('rings');
    // Smith and Johnson, then Smith's two strategies and Johnson's one with a value
    expect(count(svg, 'circle')).toBe(5);
    expect(svg).toMatch(/r="21" stroke="#1F7A7F" stroke-width="14" stroke-dasharray="66 66"/);
    const pie = dagboardPreview(dagboard({ id: 1, subtype: 'Pie Chart' }), results({ 1: { dataframe: { ...frame.dataframe, rowsIndex: { dimensions: [frame.dataframe!.rowsIndex!.dimensions![0]!] } } } }))!;
    expect(count(pie.svg, 'circle')).toBe(2);
  });
});
