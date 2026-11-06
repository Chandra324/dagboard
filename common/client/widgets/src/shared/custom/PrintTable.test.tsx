import type {
  AnyColumnType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import chroma from 'chroma-js';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import {
  cellText,
  PRINT_TABLE_MAX_ROWS,
  PRINT_WHOLE_CELL,
  PrintTable,
} from './PrintTable.tsx';

const TABLE: TableType = [
  { name: 'symbol', type: 'str', values: ['AAPL', 'MSFT', null] },
  { name: 'price', type: 'float', values: [189.5, 410.25, 12] },
  {
    name: 'date',
    type: 'date',
    values: [
      new Date(Date.UTC(2025, 11, 31)),
      new Date(Date.UTC(2026, 0, 2)),
      null,
    ],
  },
  { name: 'internal', type: 'int', values: [1, 2, 3] },
];

// The text of each row's cells, the header's first
function rows(html: string): string[][] {
  return [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
    [...row!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, cell]) => cell!)
  );
}

describe('cellText', () => {
  test("writes a cell as the table widgets do: a date in the column's format, a number in its own, and nothing for a missing one", () => {
    expect(cellText(TABLE[2]!, TABLE[2]!.values[0], undefined)).toBe(
      'Dec 31 2025, 00:00:00'
    );
    expect(cellText(TABLE[2]!, TABLE[2]!.values[0], 'YYYY-MM-DD')).toBe(
      '2025-12-31'
    );
    expect(cellText(TABLE[1]!, 410.25, '0,0.0')).toBe('410.3');
    expect(cellText(TABLE[1]!, 410.25, undefined)).toBe('410.25');
    expect(cellText(TABLE[0]!, null, undefined)).toBe('');
  });

  test('writes a file as its type and size', () => {
    const logo: AnyColumnType = { name: 'logo', type: 'bytes', values: [] };
    expect(
      cellText(logo, { typeRef: 'application/pdf', value: 'JVBERi0x' }, undefined)
    ).toBe('PDF Document, 6 bytes');
  });

  test('writes a p-value under 1e-6 as 0 at its format, rather than NaN', () => {
    expect(cellText(TABLE[1]!, 4.7e-109, '0.0000')).toBe('0.0000');
  });
});

describe('PrintTable', () => {
  test('prints the columns the widget shows, with their header, formats and heatmap colours, and hides itself on screen', () => {
    const html = renderToStaticMarkup(
      <PrintTable
        table={TABLE}
        hiddenColumns={['internal']}
        columnFormats={[['date', 'YYYY-MM-DD']]}
        heatmapColors={{ 1: [chroma('#000080'), undefined, undefined] }}
      />
    );
    expect(html).toMatch(
      /^<table class="report-print-table" style="display:none">/
    );
    expect(rows(html)).toEqual([
      ['symbol', 'price', 'date'],
      ['AAPL', '189.5', '2025-12-31'],
      ['MSFT', '410.25', '2026-01-02'],
      ['', '12', ''],
    ]);
    expect(html).toContain(
      '<td class="report-print-whole" style="--report-cell-background:#000080;color:#fff">189.5</td>'
    );
  });

  test('marks the cells of numbers, dates and times, and their groups\' aggregates, to print whole, and not text', () => {
    const classes = (html: string) =>
      [...html.matchAll(/<td( class="([^"]*)")?[^>]*>(.*?)<\/td>/g)].map(
        ([, , className, cell]) => [cell, className ?? '']
      );
    expect(
      classes(renderToStaticMarkup(<PrintTable table={TABLE} />)).slice(0, 4)
    ).toEqual([
      ['AAPL', ''],
      ['189.5', PRINT_WHOLE_CELL],
      ['Dec 31 2025, 00:00:00', PRINT_WHOLE_CELL],
      ['1', PRINT_WHOLE_CELL],
    ]);
    expect(
      classes(
        renderToStaticMarkup(
          <PrintTable
            table={TABLE}
            hiddenColumns={['date', 'internal']}
            rows={[{ group: 'Tech', depth: 0, aggregates: { price: '599.75' } }]}
            groupsHeader="sector"
          />
        )
      )
    ).toEqual([
      ['Tech', ''],
      ['', ''],
      ['599.75', PRINT_WHOLE_CELL],
    ]);
  });

  test("prints the rows it's given, with their groups' labels in a first column, indented by depth", () => {
    const html = renderToStaticMarkup(
      <PrintTable
        table={TABLE}
        hiddenColumns={['symbol', 'date', 'internal']}
        rows={[
          { group: 'Tech (2)', depth: 0, aggregates: { price: '599.75' } },
          { group: 'AAPL (1)', depth: 1, aggregates: {} },
          { index: 0 },
          { index: 2 },
        ]}
        groupsHeader="sector, symbol"
      />
    );
    expect(
      [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map(([, row]) =>
        [...row!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>|<td\/>/g)].map(
          ([, cell]) => cell ?? ''
        )
      )
    ).toEqual([
      ['sector, symbol', 'price'],
      ['Tech (2)', '599.75'],
      ['AAPL (1)', ''],
      ['', '189.5'],
      ['', '12'],
    ]);
    expect(html).toContain('<td style="padding-left:12pt">AAPL (1)</td>');
  });

  test('stops at its most rows, and says how many it leaves out', () => {
    const count = PRINT_TABLE_MAX_ROWS + 5;
    const html = renderToStaticMarkup(
      <PrintTable
        table={[
          {
            name: 'n',
            type: 'int',
            values: Array.from({ length: count }, (_, i) => i),
          },
        ]}
      />
    );
    const printed = rows(html);
    expect(printed).toHaveLength(1 + PRINT_TABLE_MAX_ROWS + 1);
    expect(printed.at(-1)).toEqual(['5 more rows, which the PDF leaves out']);
  });

  test('draws the sparkline columns as SVG, as the table widget does, when it has their color', () => {
    const table: TableType = [
      { name: 'trend', type: 'str', values: ['[1, 3, 2]', null] },
      { name: 'moves', type: 'str', values: ['[2, -1]', '[1]'] },
    ];
    const columnFormats: [string, string][] = [
      ['trend', 'sparkline'],
      ['moves', 'sparkbar'],
    ];
    const drawn = renderToStaticMarkup(
      <PrintTable
        table={table}
        columnFormats={columnFormats}
        sparklineColor="#2F8F94"
      />
    );
    expect(drawn.match(/<svg /g)).toHaveLength(4);
    expect(drawn).toContain('stroke="#2F8F94"');
    expect(drawn).toContain('fill="#910000"');
    expect(drawn).not.toContain('[1, 3, 2]');
    expect(drawn).not.toMatch(/<(image|canvas|foreignObject)/);

    const text = renderToStaticMarkup(
      <PrintTable table={table} columnFormats={columnFormats} />
    );
    expect(rows(text)[1]).toEqual(['[1, 3, 2]', '[2, -1]']);
  });
});
