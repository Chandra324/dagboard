// The table's columns as mantine-react-table defines them: each column's header and its cells
import { useMemo } from 'react';
import type { MRT_Cell, MRT_ColumnDef } from 'mantine-react-table-open';

import { CellEditor } from './CellEditor.tsx';
import { ColumnHeader } from './ColumnHeader.tsx';
import type {
  ColumnState,
  TableCellValueType,
  TableCreatorColumnOptions,
  TableDataState,
  TableVariant,
} from './table-types.ts';
import type { useColumnRename } from './useColumnRename.ts';

interface ColumnDefsProps {
  columns: ColumnState[];
  data: TableDataState[];
  byColumn: Record<string, TableCreatorColumnOptions | undefined>;
  variant: TableVariant;
  readOnly: boolean;
  showTableHeaderIcons: boolean;
  rename: ReturnType<typeof useColumnRename>;
  editCell: (cell: MRT_Cell<TableDataState>, value: TableCellValueType) => void;
  editNumberCell: (
    cell: MRT_Cell<TableDataState>,
    value: number | string
  ) => void;
}

export function useColumnDefs({
  columns,
  data,
  byColumn,
  variant,
  readOnly,
  showTableHeaderIcons,
  rename,
  editCell,
  editNumberCell,
}: ColumnDefsProps) {
  return useMemo(
    () =>
      columns.map((col, columnIndex): MRT_ColumnDef<TableDataState> => ({
        accessorKey: col.id,
        header: col.id,
        id: col.id,
        enableColumnDragging: !readOnly && byColumn[col.id]?.enableColumnDnD,
        size: variant === 'time-series' ? 125 : undefined,

        Header: () => (
          <ColumnHeader
            column={col}
            number={columnIndex + 1}
            value={rename.shownName(col)}
            showIcon={showTableHeaderIcons && !readOnly}
            primary={variant === 'time-series' && !!col.isIndex}
            onFocus={() => rename.start(col)}
            onChange={(value) => rename.type(col.id, value)}
            onBlur={() => rename.finish(col.id)}
          />
        ),
        Edit: ({ cell }) => (
          <CellEditor
            column={col}
            rowIndex={cell.row.index}
            value={data[+cell.row.index]![cell.column.id!]}
            readOnly={readOnly}
            onEdit={(value) => editCell(cell, value)}
            onEditNumber={(value) => editNumberCell(cell, value)}
          />
        ),
      })),
    [
      columns,
      data,
      byColumn,
      rename,
      showTableHeaderIcons,
      editCell,
      editNumberCell,
      variant,
      readOnly,
    ]
  );
}
