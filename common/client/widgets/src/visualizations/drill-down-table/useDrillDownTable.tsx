import { useRef } from 'react';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  useMantineReactTable,
  type MRT_ExpandedState,
  type MRT_Localization,
  type MRT_Updater,
} from 'mantine-react-table-open';

import type { useTableSurface } from '../../shared/table-surface.ts';
import type { selectableRowProps } from './row-props.ts';
import type { DrillDownRow } from './rows.ts';
import type { useColumns } from './useColumns.tsx';
import { expandCell, GroupedByBar } from './views.tsx';

/**
 * The mantine-react-table instance that draws the rows virtually, grouped by `grouping` with the
 * `expanded` groups open, unsorted and unpaged, with a filter for each column, on the surface the
 * table widgets share.
 */
export function useDrillDownTable({
  columns,
  data,
  localization,
  rowProps,
  table,
  columnFormats,
  grouping,
  expanded,
  onExpandedChange,
  surface,
}: {
  columns: ReturnType<typeof useColumns>;
  data: DrillDownRow[];
  localization: Partial<MRT_Localization>;
  rowProps: ReturnType<typeof selectableRowProps>;
  /** The table the widget draws, whose columns' formats show a group's value. */
  table: TableType;
  columnFormats: Record<string, string>;
  grouping: string[];
  expanded: MRT_ExpandedState;
  onExpandedChange: (updater: MRT_Updater<MRT_ExpandedState>) => void;
  surface: ReturnType<typeof useTableSurface>;
}) {
  const tableContainerRef = useRef<HTMLDivElement>(null);

  return useMantineReactTable({
    columns: columns,
    data: data,
    enablePagination: false,
    enableRowVirtualization: true,
    enableDensityToggle: false,
    enableColumnOrdering: false,
    enableGrouping: true,
    enableStickyHeader: true,
    enableColumnResizing: false,
    enableColumnFilters: true,
    enableColumnActions: false,
    enableColumnDragging: false,
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false,
    enableFullScreenToggle: false,
    enableTopToolbar: true,
    enableBottomToolbar: false,
    localization,
    mantineTableBodyRowProps: rowProps,
    groupedColumnMode: 'remove',
    // A group's row shows its value as the report prints it, a date as its day, where the
    // table's own would show its key
    displayColumnDefOptions: {
      'mrt-row-expand': {
        Cell: ({ row, table: mrtTable }) =>
          expandCell(row, mrtTable, table, columnFormats),
      },
    },
    defaultColumn: {
      // the below value is needed b/c the library currently doesn't support any configuration when groupedColumnMode is 'remove'
      // see: https://github.com/KevinVandy/mantine-react-table/blob/07ee2ef02e1e2c33cd61888909574908d8554b75/packages/mantine-react-table/src/hooks/display-columns/getMRT_RowExpandColumnDef.tsx#L83
      size: 400,
    },
    initialState: {
      density: 'xs',
    },
    // The grouping is the brick's Group By setting, so the bar names it with no × on its chips,
    // whose ungrouping the table would ignore
    renderToolbarAlertBannerContent: ({ table }) => (
      <GroupedByBar table={table} />
    ),
    state: {
      grouping,
      expanded,
    },
    onExpandedChange,
    mantineTableContainerProps: {
      ref: tableContainerRef,
      sx: { height: '100%' },
    },
    // On the surface the table widgets share, rather than the page's colour: its rows,
    // striped as the Table's are, and its header. Selected rows draw over it
    mantinePaperProps: {
      sx: { height: '100%' },
      style: {
        '--mrt-base-background-color': surface.row,
        '--mrt-striped-row-background-color': surface.stripedRow,
        '--mrt-row-hover-background-color': surface.hoveredRow,
        '--mrt-striped-row-hover-background-color': surface.hoveredRow,
        '--table-border-color': surface.border,
      },
    },
    mantineTableProps: { striped: 'even' },
    mantineTableHeadCellProps: {
      style: { backgroundColor: surface.header },
    },
  });
}
