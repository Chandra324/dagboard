// What the charts that need specific columns say about a table they can't draw.
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { RenderingError } from '@microquant/model/dashboards/types/RenderingError';
import { describe, expect, it } from 'vitest';

import { chartFormatGuidance } from './chart-format.ts';
import {
  tableTypeToPieChartData,
  tableTypeToSunburstDataAndLevels,
} from './table-converter.ts';

// The R starter's output: a data.frame of the first numbers and their squares, with no index
const STARTER: TableType = [
  { name: 'number', type: 'int', values: [1, 2, 3] },
  { name: 'square', type: 'float', values: [1, 4, 9] },
];

describe('chartFormatGuidance', () => {
  it("names what a sunburst needs, the table's columns, and both fixes for a table with neither", () => {
    expect(chartFormatGuidance('sunburst', STARTER, 'value')).toBe(
      'A sunburst needs one to three index columns for its rings, and a number column for their size. ' +
        'This table has number, square, and no index. ' +
        'Set Value Column Name, now "value", to one of its number columns: number, square. ' +
        'Return a table indexed by the columns to group by.'
    );
  });

  it('asks only for an index when the value column is there', () => {
    expect(chartFormatGuidance('treemap', STARTER, 'square')).toBe(
      'A tree map needs one to three index columns for its levels, and a number column for the size of their tiles. ' +
        'This table has number, square, and no index. ' +
        'Return a table indexed by the columns to group by.'
    );
  });

  it('asks only for a value column when the table has an index, and for a number column when it has none', () => {
    const indexed: TableType = [
      { name: 'region', type: 'str', isIndex: true, values: ['a', 'b'] },
      { name: 'label', type: 'str', values: ['x', 'y'] },
    ];
    expect(chartFormatGuidance('pie', indexed, 'value')).toBe(
      'A pie chart needs an index column for its slices, and a number column for their size. ' +
        'This table has label, indexed by region. ' +
        'Return a number column for the size, and name it in Value Column Name, now "value".'
    );
    expect(chartFormatGuidance('pie', [indexed[0]!], 'value')).toContain(
      'This table has only its index, region.'
    );
  });

  it('has nothing to say about a table that fits, or an empty one', () => {
    const fits: TableType = [
      { name: 'region', type: 'str', isIndex: true, values: ['a'] },
      { name: 'value', type: 'float', values: [1] },
    ];
    expect(chartFormatGuidance('sunburst', fits, 'value')).toBeNull();
    expect(chartFormatGuidance('treemap', [], 'value')).toBeNull();
  });
});

describe("the converters' errors", () => {
  it('throw the guidance, rather than a bare "not found"', () => {
    const thrown = (convert: () => unknown) => {
      try {
        convert();
      } catch (error) {
        return error;
      }
      return undefined;
    };
    const valueColumnMap = { valueColName: 'value', colorValueColName: '' };
    for (const convert of [
      () => tableTypeToSunburstDataAndLevels(STARTER, valueColumnMap),
      () => tableTypeToPieChartData(STARTER, valueColumnMap),
    ]) {
      const error = thrown(convert);
      expect(error).toBeInstanceOf(RenderingError);
      expect((error as RenderingError).renderMsg).toContain(
        'This table has number, square, and no index.'
      );
    }
  });
});
