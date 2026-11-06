import { useMemo, type ReactNode } from 'react';
import { Box } from '@mantine/core';
import type { EmotionSx } from '@mantine/emotion';
import type {
  AnyColumnType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { useChartTheme } from '../../shared/chart-theme.ts';
import { formatColumnValue } from '../../shared/utils/col-utils.ts';
import {
  AGGREGATE_OPTIONS,
  aggregateText,
  aggregationFn,
} from './aggregates.ts';
import { groupKey } from './groups.ts';

/** The colours of a Diverging Color Scale column's positive and negative numbers. */
export interface DivergingColors {
  positive: string;
  negative: string;
}

/** The colours of the Diverging Color Scale: the theme's colour axis, or blue and red. */
export function useDivergingColors(): DivergingColors {
  const dashboardTheme = useChartTheme().withColorAxis as unknown as {
    colorAxis: { minColor: string; maxColor: string };
  };
  return {
    positive: dashboardTheme.colorAxis.minColor || 'blue',
    negative: dashboardTheme.colorAxis.maxColor || 'red',
  };
}

/**
 * A column's aggregate, when Column Aggregations names one it supports: the function that makes
 * it, and the cell that shows it in a group's row.
 */
function aggregationProps(
  col: AnyColumnType,
  agg: string | undefined,
  format: string | undefined
): Record<string, unknown> {
  if (!agg) {
    return {};
  }
  if (!AGGREGATE_OPTIONS[agg]) {
    console.warn(
      `Unsupported aggregation function: ${agg} on column ${col.name}`
    );
    return {};
  }
  return {
    aggregationFn: aggregationFn(col.type, agg),
    AggregatedCell: ({ cell }: { cell: { getValue: () => unknown } }) => {
      // A group's median is undefined when it holds a missing element,
      // and so is every aggregate of a group with nothing but missing ones
      const value = cell.getValue();
      return (
        <div>{value == null ? '' : aggregateText(col, agg, value, format)}</div>
      );
    },
  };
}

/** What the table's columns show, from the widget's settings. */
interface ColumnSettings {
  columnAggregation: Record<string, string>;
  columnFormats: Record<string, string>;
  divergingColorScale: readonly string[] | undefined;
  divergingColors: DivergingColors;
}

/** The table's column for `col`, whose id is `colId`. */
function columnDef(
  col: AnyColumnType,
  colId: string,
  {
    columnAggregation,
    columnFormats,
    divergingColorScale,
    divergingColors,
  }: ColumnSettings
) {
  return {
    // The column's value by its whole name: as an accessorKey, a name with a dot, such as
    // "ret.1d", would be read as a path into the row, and its id would change the dot to "_"
    id: colId,
    accessorFn: (row: Record<string, unknown>) => row[colId],
    // NOTE: when groupedColumnMode is 'remove', the header generated for the grouping column is ALWAYS (not configurable) the grouped headers joined with ", "
    // see: https://github.com/KevinVandy/mantine-react-table/blob/07ee2ef02e1e2c33cd61888909574908d8554b75/packages/mantine-react-table/src/hooks/display-columns/getMRT_RowExpandColumnDef.tsx#L65
    //
    // Because of this (and the NOTE on the default column's size in useDrillDownTable.tsx), there is
    // a discussion with the MRT team
    // see: https://github.com/KevinVandy/mantine-react-table/discussions/537
    header: col.name,
    size: 180,
    // A group is its value's key, so that a date's groups are its days and Expanded Groups
    // names them the same anywhere; its row shows the value as its cells do
    getGroupingValue: (row: Record<string, unknown>) =>
      groupKey(col.type, row[colId]),
    // A column's filter finds the cells whose text, as they show it, holds what is typed,
    // ignoring case, so a formatted number or a date is found as it reads
    filterFn: (
      row: { getValue: (id: string) => unknown },
      id: string,
      typed: unknown
    ) =>
      String(formatColumnValue(col, row.getValue(id), columnFormats[col.name]))
        .toLowerCase()
        .includes(
          String(typed ?? '')
            .trim()
            .toLowerCase()
        ),
    // The cell's own value, which a filter's highlighted match would replace with its parts
    Cell: ({ cell }: { cell: { getValue: () => unknown } }) => {
      const value = cell.getValue();
      const sx: EmotionSx = {};
      if (
        divergingColorScale?.includes(col.name) &&
        typeof value === 'number'
      ) {
        sx.color =
          value >= 0 ? divergingColors.positive : divergingColors.negative;
      }
      return (
        <Box sx={sx}>
          {
            // A format applies to numbers, so a cell of another type with one, such as text,
            // shows its value as it is
            formatColumnValue(col, value, columnFormats[col.name]) as ReactNode
          }
        </Box>
      );
    },
    ...aggregationProps(
      col,
      columnAggregation[col.name],
      columnFormats[col.name]
    ),
  };
}

/**
 * The table's columns, by their ids `colIds`, and none for a table without rows. They follow the
 * settings by their content, and the time zone, in which they show times.
 */
export function useColumns(
  table: TableType,
  colIds: string[],
  timeZone: string | null,
  settings: ColumnSettings
) {
  const { columnAggregation, columnFormats, divergingColorScale } = settings;
  const { positive, negative } = settings.divergingColors;
  const divergingKey = JSON.stringify(divergingColorScale);
  return useMemo(() => {
    if ((table[0]?.values.length ?? 0) === 0) return [];
    return table.map((col, colIdx) =>
      columnDef(col, colIds[colIdx]!, {
        columnAggregation,
        columnFormats,
        divergingColorScale,
        divergingColors: { positive, negative },
      })
    );
  }, [
    table,
    colIds,
    timeZone,
    columnAggregation,
    columnFormats,
    divergingKey,
    positive,
    negative,
  ]);
}
