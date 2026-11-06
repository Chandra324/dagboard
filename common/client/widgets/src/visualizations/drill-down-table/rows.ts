import { useMemo } from 'react';
import type {
  ScalarType,
  ScalarTypeMap,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { columnIds } from '../../shared/utils/col-utils.ts';

/** A row of the table: each cell by its column's id. */
export type DrillDownRow = Record<string, ScalarTypeMap[ScalarType]>;

/** The table's rows, each holding its cells by the ids of their columns, `colIds`. */
export function tableRows(table: TableType, colIds: string[]): DrillDownRow[] {
  const rows = (table[0]?.values ?? []).map(() => ({}) as DrillDownRow);
  table.forEach((col, colIdx) => {
    col.values.forEach((val, rowIdx) => {
      rows[rowIdx]![colIds[colIdx]!] = val as ScalarTypeMap[ScalarType];
    });
  });
  return rows;
}

/**
 * The table's columns' ids and its rows. A row holds each cell by its column's id, so that two
 * columns of the same name keep their own values: the first is known by the name, which the
 * settings use.
 */
export function useTableRows(table: TableType): {
  colIds: string[];
  data: DrillDownRow[];
} {
  const colIds = useMemo(() => columnIds(table), [table]);
  const data = useMemo(() => tableRows(table, colIds), [table, colIds]);
  return { colIds, data };
}

/**
 * The groups by the columns the table draws, by their ids: an empty table has no columns, and a
 * Group By column can be missing from the table or hidden, which the table can't group by.
 */
export function drawnGroupingOf(
  columns: readonly { id: string }[],
  grouping: readonly string[] | undefined
): string[] {
  const drawn = new Set(columns.map(({ id }) => id));
  return (grouping ?? []).filter((group) => drawn.has(group));
}
