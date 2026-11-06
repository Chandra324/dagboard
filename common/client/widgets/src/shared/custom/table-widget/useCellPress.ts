import { useCallback, useRef, type MouseEvent } from 'react';
import { isEqual } from 'lodash-es';

import type { Cell, CoordinateRange, SelectionType } from './table-types.ts';

/** How long a press waits for a second one, which makes it a double click */
const CLICK_MS = 200;

interface CellPressOptions {
  selectionType: SelectionType;
  onSelect: ((coordinateRange: CoordinateRange) => void) | undefined;
  keepCell: (rowIdx: number, colIdx: number) => void;
  selectCell: (rowIdx: number, colIdx: number) => void;
}

/**
 * The mouse on the table's cells. A click selects what the Selection Mode selects, and in the
 * range mode a press and a release select the range between them. A double click selects
 * nothing, so that the browser can highlight a cell's text.
 */
export function useCellPress({
  selectionType,
  onSelect,
  keepCell,
  selectCell,
}: CellPressOptions) {
  const clickTimeout = useRef<NodeJS.Timeout | null>(null);
  // The cell a single press went down on, once it isn't a double click's
  const pressed = useRef<Cell | null>(null);

  const onCellMouseDown = useCallback(
    (e: MouseEvent, rowIdx: number, colIdx: number) => {
      keepCell(rowIdx, colIdx);
      if (clickTimeout.current) {
        // A second press: a double click, which leaves the cell's text to the browser
        clearTimeout(clickTimeout.current);
        clickTimeout.current = null;
      } else {
        e.preventDefault();
        clickTimeout.current = setTimeout(() => {
          pressed.current = { rowIdx, colIdx };
          clickTimeout.current = null;
        }, CLICK_MS);
      }
    },
    [keepCell]
  );

  const onCellMouseUp = useCallback(
    (e: MouseEvent, rowIdx: number, colIdx: number) => {
      e.preventDefault();
      // After the press's own wait, which set the pressed cell: the two waits are as long, and
      // the release's starts later
      setTimeout(() => {
        if (pressed.current != null) {
          if (selectionType === 'range') {
            onSelect?.({
              startRow: Math.min(rowIdx, pressed.current.rowIdx),
              startCol: Math.min(colIdx, pressed.current.colIdx),
              endRow: Math.max(rowIdx, pressed.current.rowIdx),
              endCol: Math.max(colIdx, pressed.current.colIdx),
            });
          } else if (isEqual(pressed.current, { rowIdx, colIdx })) {
            selectCell(rowIdx, colIdx);
          }
          pressed.current = null;
        }
      }, CLICK_MS);
    },
    [selectionType, onSelect, selectCell]
  );

  return { pressed, onCellMouseDown, onCellMouseUp };
}
