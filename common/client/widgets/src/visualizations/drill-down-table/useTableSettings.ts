import { useMemo } from 'react';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { scalarMapToMap } from '../../shared/utils/map-utils.ts';
import type { TableVizWidgetProps } from './config.ts';

type Settings = TableVizWidgetProps['settings'];

/**
 * The table the widget draws, without its hidden columns, and its columns' aggregates and formats,
 * by their names. An edit gives the widget new settings with the same input, so they follow the
 * settings by their content.
 */
export function useTableSettings(
  unfilteredTable: TableType,
  {
    'Column Aggregations': serializedColumnAggregations,
    'Column Formats': serializedColumnFormats,
    'Hide Columns': hideColumns,
  }: Pick<Settings, 'Column Aggregations' | 'Column Formats' | 'Hide Columns'>
): {
  table: TableType;
  columnAggregation: Record<string, string>;
  columnFormats: Record<string, string>;
} {
  const aggregationsKey = JSON.stringify(serializedColumnAggregations);
  const formatsKey = JSON.stringify(serializedColumnFormats);
  const hiddenKey = JSON.stringify(hideColumns);
  const columnAggregation = useMemo(
    () =>
      scalarMapToMap(serializedColumnAggregations) as Record<string, string>,
    [aggregationsKey]
  );
  const columnFormats = useMemo(
    () => scalarMapToMap(serializedColumnFormats) as Record<string, string>,
    [formatsKey]
  );
  const table = useMemo(
    () => unfilteredTable.filter((col) => !hideColumns.includes(col.name)),
    [unfilteredTable, hiddenKey]
  );
  return { table, columnAggregation, columnFormats };
}
