import type { Cell } from './table-types.ts';

/** The rows that Page Up and Page Down move the keyboard's cell by */
const PAGE_ROWS = 10;

/**
 * The cell a key moves the keyboard's cell to, from a cell, or undefined for a key that doesn't
 * move it. The arrows move by a cell, Home and End to the row's first or last column, and with
 * Ctrl or ⌘ to the table's first or last row too, and Page Up and Page Down by a page of rows.
 * The header's row is -1, which only the up arrow and Ctrl + Home reach from the body.
 */
export function cellAfterKey(
  key: string,
  from: Cell,
  shownColumns: number[],
  rowCount: number,
  ctrl: boolean
): Cell | undefined {
  const { rowIdx, colIdx } = from;
  const at = shownColumns.indexOf(colIdx);
  const lastRow = rowCount - 1;
  const firstRow = rowIdx < 0 ? -1 : 0;
  switch (key) {
    case 'ArrowUp':
      return { rowIdx: Math.max(rowIdx - 1, -1), colIdx };
    case 'ArrowDown':
      return { rowIdx: Math.min(rowIdx + 1, lastRow), colIdx };
    case 'ArrowLeft':
      return { rowIdx, colIdx: shownColumns[Math.max(at - 1, 0)]! };
    case 'ArrowRight':
      return {
        rowIdx,
        colIdx: shownColumns[Math.min(at + 1, shownColumns.length - 1)]!,
      };
    case 'Home':
      return { rowIdx: ctrl ? -1 : rowIdx, colIdx: shownColumns[0]! };
    case 'End':
      return {
        rowIdx: ctrl ? Math.max(lastRow, rowIdx) : rowIdx,
        colIdx: shownColumns[shownColumns.length - 1]!,
      };
    case 'PageUp':
      return { rowIdx: Math.max(rowIdx - PAGE_ROWS, firstRow), colIdx };
    case 'PageDown':
      return {
        rowIdx: Math.max(Math.min(rowIdx + PAGE_ROWS, lastRow), rowIdx),
        colIdx,
      };
    default:
      return undefined;
  }
}
