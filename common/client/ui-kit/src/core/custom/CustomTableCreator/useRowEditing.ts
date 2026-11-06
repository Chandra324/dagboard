// The edits to the table's rows and cells: adding, clearing, deleting and moving a row, and
// editing a cell. Each hands the new rows to `onDataChange`, and does nothing in a read-only table.
import { useCallback } from 'react';
import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import type {
  MRT_Cell,
  MRT_Row,
  MRT_TableInstance,
} from 'mantine-react-table-open';

import { TABLE_DATA_TYPE_CONFIG } from './table-columns.ts';
import type {
  ColumnState,
  TableCellValueType,
  TableDataState,
} from './table-types.ts';

interface RowEditingProps {
  data: TableDataState[];
  columns: ColumnState[];
  readOnly: boolean;
  onDataChange: (data: TableDataState[]) => void;
}

export function useRowEditing({
  data,
  columns,
  readOnly,
  onDataChange,
}: RowEditingProps) {
  /** Adds a row at the end, each cell holding its column type's default */
  const addRow = () => {
    if (readOnly) return;

    const newRow = columns.reduce((acc, col) => {
      acc[col.id] = generateDefault(
        col.dataType,
        'scalar'
      ) as TableCellValueType;

      return acc;
    }, {} as TableDataState);
    onDataChange([...data, newRow]);
  };

  const editCell = useCallback(
    (cell: MRT_Cell<TableDataState>, newVal: TableCellValueType) => {
      if (readOnly) return;

      const newData = [...data];

      newData[+cell.row.index]![cell.column.id!] = newVal;

      onDataChange(newData);
    },
    [data, onDataChange, readOnly]
  );

  // A number cell keeps a number, or no value once emptied, never the text of one being typed,
  // such as `-`, which would go to the brick as text in a number column
  const editNumberCell = useCallback(
    (cell: MRT_Cell<TableDataState>, value: number | string) => {
      if (value === '') editCell(cell, null);
      else if (typeof value === 'number') editCell(cell, value);
    },
    [editCell]
  );

  /** Sets each of the row's cells to the empty value of its column's type */
  const clearRow = (row: MRT_Row<TableDataState>) => {
    if (readOnly) return;

    const newData = [...data];
    newData[row.index] = Object.keys(newData[row.index]!).reduce((acc, key) => {
      acc[key] =
        TABLE_DATA_TYPE_CONFIG[
          columns.find((col) => col.id === key)!.dataType!
        ]!.inputDefaultValue;
      return acc;
    }, {} as TableDataState);
    onDataChange(newData);
  };

  const deleteRow = (row: MRT_Row<TableDataState>) => {
    if (readOnly) return;

    const newData = [...data];
    newData.splice(row.index, 1);
    onDataChange(newData);
  };

  /** Moves the row being dragged to where the row it's over is */
  const dropRow = (table: MRT_TableInstance<TableDataState>) => {
    if (readOnly) return;

    const { draggingRow, hoveredRow } = table.getState();

    if (hoveredRow && draggingRow) {
      const newData = [...data];
      const draggedRow = newData.splice(draggingRow.index, 1)[0]!;
      newData.splice(
        (hoveredRow as MRT_Row<TableDataState>).index,
        0,
        draggedRow
      );
      onDataChange(newData);
    }
  };

  return { addRow, editCell, editNumberCell, clearRow, deleteRow, dropRow };
}
