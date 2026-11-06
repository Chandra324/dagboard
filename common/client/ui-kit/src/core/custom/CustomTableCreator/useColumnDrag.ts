// Dragging a column to another place. A column moves only among its kind, the index columns or
// the value columns, and the column it's over shows whether it may drop there: a dashed line in
// the primary color under one of its kind, a red dashed box around one of the other kind.
import { useState } from 'react';
import type { EmotionSx } from '@mantine/emotion';
import type { MRT_Column } from 'mantine-react-table-open';

import { INTERNAL_COLUMN_IDS } from './table-columns.ts';
import type { ColumnState, TableDataState } from './table-types.ts';

interface ColumnDragProps {
  columns: ColumnState[];
  readOnly: boolean;
  onColumnsChange: (columns: ColumnState[]) => void;
}

/** The column being dragged, and the one it's over */
interface DropTarget {
  /** The hovered column's place among the row's cells, after the rows' drag handles, from 1 */
  cellPosition: number;
  /** Whether both are index columns, or both value columns */
  sameKind: boolean;
  sameColumn: boolean;
}

export function useColumnDrag({
  columns,
  readOnly,
  onColumnsChange,
}: ColumnDragProps) {
  const [draggingColumn, setDraggingColumn] =
    useState<MRT_Column<TableDataState> | null>(null);
  const [hoveredColumn, setHoveredColumn] = useState<Partial<
    MRT_Column<TableDataState>
  > | null>(null);

  /** Takes the table's new order of columns, if the dragged column moved among its kind */
  const changeColumnOrder = (newOrder: string[]) => {
    if (readOnly) return;

    if (!draggingColumn) return;
    const draggingCol = columns.find((col) => col.id === draggingColumn?.id)!;
    const hoveredCol = columns.find((col) => col.id === hoveredColumn?.id)!;

    if (!!draggingCol.isIndex !== !!hoveredCol.isIndex) {
      return;
    }

    const newColsWithoutInternal = newOrder.filter(
      (colName) => !INTERNAL_COLUMN_IDS.includes(colName)
    );

    const newCols = newColsWithoutInternal.map((colName) => {
      const col = columns.find((col) => col.id === colName)!;
      return col;
    });

    onColumnsChange(newCols);
  };

  const dropTarget = (): DropTarget | undefined => {
    if (!draggingColumn || !hoveredColumn) return undefined;

    const draggingCol = columns.find((col) => col.id === draggingColumn.id)!;
    const hoveredCol = columns.find((col) => col.id === hoveredColumn.id)!;
    const hoveredColumnIndex = columns.findIndex(
      (col) => col.id === hoveredColumn.id
    );
    return {
      cellPosition: hoveredColumnIndex + 2,
      sameKind: !!draggingCol.isIndex === !!hoveredCol.isIndex,
      sameColumn: draggingCol === hoveredCol,
    };
  };

  /** The header row's highlight: the top of a red box around a column of the other kind */
  const headRowSx = (): EmotionSx | undefined => {
    const target = dropTarget();
    if (!target || target.sameKind) return undefined;

    return () => ({
      [`& th:nth-of-type(${target.cellPosition})`]: {
        borderRight: `2px dashed red!important`,
        borderTop: `2px dashed red!important`,
        borderLeft: `2px dashed red!important`,
      },
    });
  };

  /** A body row's highlight, given its place among the rows drawn and the table's row count */
  const bodyRowSx = (
    renderedRowIndex: number | undefined,
    rowCount: number
  ): EmotionSx | undefined => {
    const target = dropTarget();
    if (!target) return undefined;
    const isLastRow = renderedRowIndex === rowCount - 1;

    if (target.sameKind) {
      if (target.sameColumn) return undefined;
      return (theme) => ({
        [`& td:nth-of-type(${target.cellPosition})`]: {
          borderBottom: isLastRow
            ? `2px dashed ${theme.colors.customPrimary}!important`
            : 'none',
        },
      });
    }

    return () => ({
      [`& td:nth-of-type(${target.cellPosition})`]: {
        borderRight: `2px dashed red!important`,
        borderLeft: `2px dashed red!important`,
        borderBottom: isLastRow ? `2px dashed red!important` : 'none',
      },
    });
  };

  return {
    draggingColumn,
    setDraggingColumn,
    hoveredColumn,
    setHoveredColumn,
    changeColumnOrder,
    headRowSx,
    bodyRowSx,
  };
}
