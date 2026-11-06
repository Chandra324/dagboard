import { useCallback } from 'react';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import type { CoordinateRange, SelectionType } from './table-types.ts';

/** What a click, or Enter or Space, on a header or a cell selects, for the Selection Mode */
export function useSelect(
  table: TableType,
  selectionType: SelectionType,
  onSelect: ((coordinateRange: CoordinateRange) => void) | undefined,
  rowCount: number
) {
  /** Selects what a click on a header selects, for the Selection Mode */
  const selectColumn = useCallback(
    (colIdx: number) => {
      const col = table[colIdx]!;
      if (
        selectionType === 'default' ||
        (selectionType === 'column' && !col.isIndex)
      ) {
        onSelect?.({
          startRow: 0,
          startCol: colIdx,
          endRow: rowCount - 1,
          endCol: colIdx,
        });
      }
    },
    [table, selectionType, onSelect, rowCount]
  );

  /** Selects what a click on a cell selects, for the Selection Mode */
  const selectCell = useCallback(
    (rowIdx: number, colIdx: number) => {
      const col = table[colIdx]!;
      if (
        selectionType === 'default' ||
        selectionType === 'range' ||
        (selectionType === 'cell' && !col.isIndex)
      ) {
        onSelect?.({
          startRow: rowIdx,
          startCol: colIdx,
          endRow: rowIdx,
          endCol: colIdx,
        });
      } else if (selectionType === 'column' && !col.isIndex) {
        onSelect?.({
          startRow: 0,
          startCol: colIdx,
          endRow: rowCount - 1,
          endCol: colIdx,
        });
      } else if (selectionType === 'row') {
        onSelect?.({
          startRow: rowIdx,
          startCol: 0,
          endRow: rowIdx,
          endCol: table.length - 1,
        });
      }
    },
    [table, selectionType, onSelect, rowCount]
  );

  return { selectColumn, selectCell };
}
