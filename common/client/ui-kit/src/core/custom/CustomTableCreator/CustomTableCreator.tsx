import { t } from '@microquant/model/core/i18n/locale';
import { useState, type ReactNode } from 'react';
import { Box, Flex, Portal, Text, type MantineStyleProps } from '@mantine/core';
import {
  MantineReactTable,
  useMantineReactTable,
} from 'mantine-react-table-open';

import { useMrtLocalization } from '../../i18n/useMrtLocalization.ts';
import useSynchronizedState from '../../hooks/useSynchronizedState.ts';
import { cv } from '../../utils/constants.ts';
import { CommonResponsiveMRT } from '../../common/CommonResponsiveMRT.tsx';
import { ColumnActionMenuItems } from './ColumnActionMenuItems.tsx';
import { resolveColumnOptions } from './column-options.ts';
import { RowActionMenuItems } from './RowActionMenuItems.tsx';
import {
  FIRST_INTERNAL_COLUMN_IDS,
  LAST_INTERNAL_COLUMN_IDS,
} from './table-columns.ts';
import {
  BODY_CELL_SX,
  EDITABLE_DISPLAY_COLUMNS,
  HEAD_CELL_SX,
  TOP_TOOLBAR_SX,
} from './table-styles.ts';
import type {
  TableCreatorColumnOptions,
  TableCreatorState,
  TableDataState,
  ColumnState,
  TableVariant,
} from './table-types.ts';
import { ToolbarActions } from './ToolbarActions.tsx';
import { useColumnDefs } from './useColumnDefs.tsx';
import { useColumnDrag } from './useColumnDrag.ts';
import { useColumnEditing } from './useColumnEditing.ts';
import { useColumnRename } from './useColumnRename.ts';
import { useRowEditing } from './useRowEditing.ts';
import classes from './CustomTableCreator.module.css';

export { newColumnName } from './table-columns.ts';
export type { ColumnState, TableCreatorState, TableDataState };

export interface TableCreatorProps extends TableCreatorState {
  columnOptions?: TableCreatorColumnOptions;
  onDataChange: (data: TableDataState[]) => void;
  onColumnsChange: (columns: ColumnState[]) => void;
  mah?: MantineStyleProps['mah'];
  variant?: TableVariant;
  readOnly?: boolean;
  'data-autofocus'?: boolean;
  error?: ReactNode;
}

/**
 * An editable table of typed columns, for an input that takes a table, a series or a time series.
 * The columns and rows are the caller's: each edit hands the new ones to `onColumnsChange` or
 * `onDataChange`. What the user may change follows the variant, then `columnOptions`, then each
 * column's own options.
 */
export const CustomTableCreator = ({
  data,
  columns,
  columnOptions,
  onDataChange,
  onColumnsChange,
  variant = 'default',
  readOnly = false,
  mah,
  'data-autofocus': dataAutofocus = false,
  error,
}: TableCreatorProps) => {
  const [isFullScreen, setIsFullScreen] = useState(false);
  // The table's own text in the chosen language
  const localization = useMrtLocalization();

  const options = resolveColumnOptions(columns, variant, columnOptions);
  const { byColumn, limits } = options;
  const {
    enableColumnResizing,
    requireUniqueIndexes,
    firstValueColForcedDataType,
    showTableHeaderIcons,
  } = options.table;

  const rows = useRowEditing({ data, columns, readOnly, onDataChange });
  const columnEdits = useColumnEditing({
    data,
    columns,
    readOnly,
    canAddValueColumn: limits.canAddValueColumn,
    firstValueColForcedDataType,
    onDataChange,
    onColumnsChange,
  });
  const rename = useColumnRename({
    columns,
    readOnly,
    byColumn,
    requireUniqueIndexes,
    onColumnsChange,
  });
  const drag = useColumnDrag({ columns, readOnly, onColumnsChange });

  const [columnOrder] = useSynchronizedState([
    ...FIRST_INTERNAL_COLUMN_IDS,
    ...columns.map(({ id }) => id),
    ...LAST_INTERNAL_COLUMN_IDS,
  ]);

  const mrtColumns = useColumnDefs({
    columns,
    data,
    byColumn,
    variant,
    readOnly,
    showTableHeaderIcons,
    rename,
    editCell: rows.editCell,
    editNumberCell: rows.editNumberCell,
  });

  const errorBorder = error ? cv.error : undefined;

  const table = useMantineReactTable({
    columns: mrtColumns,
    data,
    state: {
      columnOrder,
      draggingColumn: drag.draggingColumn,
      hoveredColumn: drag.hoveredColumn,
      isFullScreen,
      density: 'xs',
    },
    onDraggingColumnChange: drag.setDraggingColumn,
    onHoveredColumnChange: drag.setHoveredColumn,
    onColumnOrderChange: (newOrder) =>
      drag.changeColumnOrder(newOrder as string[]),
    onIsFullScreenChange: setIsFullScreen,
    localization,
    enableEditing: true,
    editDisplayMode: 'table',
    enableStickyHeader: true,
    enableColumnActions: !readOnly,
    enableColumnDragging: !readOnly,
    enableColumnOrdering: !readOnly,
    enableColumnResizing: !readOnly && enableColumnResizing,
    layoutMode: 'grid',
    enableRowOrdering: !readOnly,
    mantineRowDragHandleProps: ({ table }) => ({
      onDragEnd: () => rows.dropRow(table),
    }),
    enableRowActions: !readOnly,
    enableRowVirtualization: true,
    // and only the columns in view too, so that a frame of hundreds of columns shows at once
    enableColumnVirtualization: true,
    enableBottomToolbar: false,
    enablePagination: false,
    enableFullScreenToggle: true,
    enableDensityToggle: false,
    enableGlobalFilter: false,
    enableHiding: false,
    enableColumnFilters: false,
    enableSorting: false,
    mantineTableContainerProps: {
      mah,
      ...(dataAutofocus ? { 'data-autofocus': true } : {}),
    },

    mantineTableHeadCellProps: { sx: HEAD_CELL_SX },
    mantineTableBodyCellProps: { sx: BODY_CELL_SX },
    mantineTopToolbarProps: { sx: TOP_TOOLBAR_SX },
    mantinePaperProps: {
      className: classes.root,
      style: { borderColor: errorBorder },
    },
    mantineTableHeadRowProps: () => {
      const sx = drag.headRowSx();
      return { style: { borderColor: errorBorder }, ...(sx ? { sx } : {}) };
    },
    mantineTableBodyRowProps: ({ renderedRowIndex }) => {
      const sx = drag.bodyRowSx(renderedRowIndex, data.length);
      return sx ? { sx } : {};
    },

    displayColumnDefOptions: readOnly ? {} : EDITABLE_DISPLAY_COLUMNS,
    renderEmptyRowsFallback: () => (
      <Flex justify="center" align="center" h="100px">
        <Text c="dimmed">{t('No data')}</Text>
      </Flex>
    ),
    renderRowActionMenuItems: ({ row }) => (
      <RowActionMenuItems
        onClear={() => rows.clearRow(row)}
        onDelete={() => rows.deleteRow(row)}
      />
    ),
    renderColumnActionsMenuItems: ({ internalColumnMenuItems, column }) => (
      <ColumnActionMenuItems
        column={columns.find((col) => col.id === column.id)}
        options={byColumn[column.id]}
        limits={limits}
        internalItems={internalColumnMenuItems}
        onSetDataType={(dataType) =>
          columnEdits.setColumnDataType(column.id, dataType)
        }
        onSetIsIndex={(isIndex) =>
          columnEdits.setColumnIsIndex(column.id, isIndex)
        }
        onClear={() => columnEdits.clearColumn(column.id)}
        onDelete={() => columnEdits.deleteColumn(column.id)}
      />
    ),
    renderToolbarInternalActions: () =>
      readOnly ? null : (
        <ToolbarActions
          canAddColumn={options.canAddColumn}
          noColumns={columns.length === 0}
          isFullScreen={isFullScreen}
          onAddColumn={columnEdits.addColumn}
          onAddRow={rows.addRow}
          onToggleFullScreen={() => setIsFullScreen(!isFullScreen)}
        />
      ),
  });

  const view = (
    <CommonResponsiveMRT>
      <MantineReactTable table={table} />
    </CommonResponsiveMRT>
  );

  if (isFullScreen) {
    return (
      <Portal>
        <Box style={{ position: 'fixed', inset: 0, zIndex: 299 }}>{view}</Box>
      </Portal>
    );
  }

  return view;
};
