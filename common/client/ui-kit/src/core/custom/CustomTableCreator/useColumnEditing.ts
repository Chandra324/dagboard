// The edits to the table's columns from its toolbar and its column menus: adding a column, and
// changing, clearing or deleting one. Each does nothing in a read-only table.
import type { ScalarType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { newColumnName } from './table-columns.ts';
import type { ColumnState, TableDataState } from './table-types.ts';

interface ColumnEditingProps {
  data: TableDataState[];
  columns: ColumnState[];
  readOnly: boolean;
  /** Whether a value column may be added, or else only an index column */
  canAddValueColumn: boolean;
  /** The data type of the first column of an empty table */
  firstValueColForcedDataType: ScalarType | undefined;
  onDataChange: (data: TableDataState[]) => void;
  onColumnsChange: (columns: ColumnState[]) => void;
}

export function useColumnEditing({
  data,
  columns,
  readOnly,
  canAddValueColumn,
  firstValueColForcedDataType,
  onDataChange,
  onColumnsChange,
}: ColumnEditingProps) {
  /** Adds a string column: a value column at the end, or else an index column after the others */
  const addColumn = () => {
    if (readOnly) return;

    const newCol = newColumnName(columns);

    if (canAddValueColumn) {
      onColumnsChange([
        ...columns,
        {
          name: newCol,
          dataType:
            columns.length === 0 ? firstValueColForcedDataType || 'str' : 'str',
          id: newCol,
        },
      ]);
    } else {
      const indexColumns = columns.filter((col) => col.isIndex);
      const valueColumns = columns.filter((col) => !col.isIndex);
      onColumnsChange([
        ...indexColumns,
        {
          name: newCol,
          dataType: 'str',
          id: newCol,
          isIndex: true,
        },
        ...valueColumns,
      ]);
    }
  };

  /** Removes the column's value from each row */
  const clearColumn = (columnId: string) => {
    if (readOnly) return;

    const newData = [...data];

    newData.forEach((row) => {
      delete row[columnId];
    });

    onDataChange(newData);
  };

  /** Changes the column's data type, which clears its values */
  const setColumnDataType = (columnId: string, newType: ScalarType) => {
    if (readOnly) return;

    clearColumn(columnId);

    onColumnsChange(
      columns.map((col) => {
        if (col.id === columnId) {
          return { ...col, dataType: newType };
        }
        return col;
      })
    );
  };

  /**
   * Makes the column an index column or a value column. The index columns stay first, and a
   * column that stops being an index moves after the value columns: as the index columns come
   * first, it's the first value column, whose place is dropped once it's added at the end.
   */
  const setColumnIsIndex = (columnId: string, isIndex: boolean) => {
    if (readOnly) return;

    const updatedColumns = columns.map((col) => {
      if (col.id === columnId) {
        return { ...col, isIndex };
      }
      return col;
    });
    const indexColumns = updatedColumns.filter((col) => col.isIndex);
    const nonIndexColumns = updatedColumns.filter((col) => !col.isIndex);

    if (!isIndex) {
      nonIndexColumns.splice(
        nonIndexColumns.length,
        0,
        updatedColumns.find((col) => col.id === columnId)!
      );

      nonIndexColumns.shift();
    }

    const orderedColumns = [...indexColumns, ...nonIndexColumns];

    onColumnsChange(orderedColumns);
  };

  /** Removes the column, and its value from each row */
  const deleteColumn = (columnId: string) => {
    if (readOnly) return;

    const newCols = columns.filter((col) => col.id !== columnId);

    const newData = [...data];

    newData.forEach((row) => {
      delete row[columnId];
    });

    onDataChange(newData);

    onColumnsChange(newCols);
  };

  return {
    addColumn,
    clearColumn,
    setColumnDataType,
    setColumnIsIndex,
    deleteColumn,
  };
}
