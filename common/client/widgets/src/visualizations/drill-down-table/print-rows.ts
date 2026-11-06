import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { MRT_Row, MRT_TableInstance } from 'mantine-react-table-open';

import { cellText, type PrintRow } from '../../shared/custom/PrintTable.tsx';
import { AGGREGATE_OPTIONS, aggregateText } from './aggregates.ts';
import type { DrillDownRow } from './rows.ts';

/**
 * A group's value as its row shows it, in its column's format: a group row's values are its first
 * data row's.
 */
export function groupText(
  row: MRT_Row<DrillDownRow>,
  table: TableType,
  columnFormats: Record<string, string>
): string {
  const groupCol = table.find(({ name }) => name === row.groupingColumnId);
  return groupCol
    ? cellText(
        groupCol,
        row.original[groupCol.name],
        columnFormats[groupCol.name]
      )
    : String(row.groupingValue ?? '');
}

/**
 * A row as the report prints it: a data row by its index, or a group's with its value and count, as
 * the table's first column shows them, and its aggregates. The columns of `grouping`, which the
 * table groups by, have none, as on screen: a group's row holds their first row's values in their
 * place, which an aggregate such as extent can't show, and its label shows the group's value.
 */
export function printRow(
  row: MRT_Row<DrillDownRow>,
  table: TableType,
  columnFormats: Record<string, string>,
  columnAggregation: Record<string, string>,
  grouping: readonly string[]
): PrintRow {
  if (!row.getIsGrouped()) {
    return { index: row.index };
  }
  const value = groupText(row, table, columnFormats);
  const aggregates: Record<string, string> = {};
  for (const col of table) {
    if (grouping.includes(col.name)) continue;
    const agg = columnAggregation[col.name];
    const option = agg ? AGGREGATE_OPTIONS[agg] : undefined;
    const aggregate = option ? row.getValue(col.name) : undefined;
    if (option && aggregate != null) {
      aggregates[col.name] = aggregateText(
        col,
        agg!,
        aggregate,
        columnFormats[col.name]
      );
    }
  }
  return {
    group: `${value} (${row.subRows?.length ?? 0})`,
    depth: row.depth,
    aggregates,
  };
}

/** The rows the table shows, the groups and the rows the viewer expanded, as the report prints them. */
export function printRows(
  mrt: MRT_TableInstance<DrillDownRow>,
  table: TableType,
  columnFormats: Record<string, string>,
  columnAggregation: Record<string, string>
): PrintRow[] {
  const { grouping } = mrt.getState();
  return mrt
    .getRowModel()
    .rows.map((row) =>
      printRow(row, table, columnFormats, columnAggregation, grouping)
    );
}
