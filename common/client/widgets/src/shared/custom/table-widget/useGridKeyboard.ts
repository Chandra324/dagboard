import {
  useCallback,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { withBrowserModifier } from '@microquant/ui-kit/core/utils/browser-keys.ts';
import type { TableVirtuosoHandle } from 'react-virtuoso';

import { cellAfterKey } from './grid-keys.ts';
import type { Cell, CoordinateRange, SelectionType } from './table-types.ts';

interface GridKeyboardOptions {
  rowCount: number;
  /** The columns on screen, by their index in the table */
  shownColumns: number[];
  selectionType: SelectionType;
  onSelect: ((coordinateRange: CoordinateRange) => void) | undefined;
  selectColumn: (colIdx: number) => void;
  selectCell: (rowIdx: number, colIdx: number) => void;
}

/**
 * The table as a grid, as WAI-ARIA's pattern has it: one Tab stop, the cell the keyboard is on,
 * which the arrow keys move and Enter or Space selects as a click does. It starts on the first
 * row's first cell, or the header's when there are no rows.
 *
 * The table draws only the rows in view, so a cell moved to takes the focus once it's drawn,
 * through `activeRef`, and while the keyboard's cell has scrolled away the scroll area is the
 * Tab stop instead, and gives the focus to a row in view.
 */
export function useGridKeyboard({
  rowCount,
  shownColumns,
  selectionType,
  onSelect,
  selectColumn,
  selectCell,
}: GridKeyboardOptions) {
  const [keyCell, setKeyCell] = useState<Cell | null>(null);
  const activeCell: Cell | undefined =
    keyCell &&
    keyCell.rowIdx < rowCount &&
    shownColumns.includes(keyCell.colIdx)
      ? keyCell
      : shownColumns[0] === undefined
        ? undefined
        : { rowIdx: rowCount > 0 ? 0 : -1, colIdx: shownColumns[0] };
  // The cell moved to, which takes the focus once it's drawn: the table draws the rows in view
  const focusPending = useRef(false);
  // Whether the keyboard's cell is drawn: when it has scrolled away, the scroll area is the Tab
  // stop instead, and gives the focus to a row in view
  const [activeDrawn, setActiveDrawn] = useState(false);
  const virtuosoRef = useRef<TableVirtuosoHandle>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  // Where a range that Shift and the arrows extend starts
  const rangeAnchor = useRef<Cell | null>(null);

  /** Focuses a cell, and scrolls all of it into view, below the sticky header that would cover it */
  const focusCell = useCallback((el: HTMLElement) => {
    el.focus({ preventScroll: true });
    // After the frame in which the table scrolls to a row it has just drawn
    requestAnimationFrame(() => {
      if (!el.isConnected) return;
      el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      const head = el.closest('table')?.querySelector('thead');
      const scroller = scrollerRef.current;
      if (el.tagName !== 'TD' || !head || !scroller) return;
      const covered =
        head.getBoundingClientRect().bottom - el.getBoundingClientRect().top;
      if (covered > 0) scroller.scrollTop -= covered;
    });
  }, []);

  /** The ref of the keyboard's cell, which takes the focus when it's drawn after a move */
  const activeRef = useCallback(
    (el: HTMLTableCellElement | null) => {
      setActiveDrawn(el != null);
      if (el && focusPending.current) {
        focusPending.current = false;
        focusCell(el);
      }
    },
    [focusCell]
  );

  /** Moves the keyboard's cell, scrolling its row into view */
  const moveTo = (cell: Cell) => {
    if (
      activeCell?.rowIdx === cell.rowIdx &&
      activeCell.colIdx === cell.colIdx
    ) {
      const el = scrollerRef.current?.querySelector<HTMLElement>(
        `[data-row="${cell.rowIdx}"][data-col="${cell.colIdx}"]`
      );
      if (el) focusCell(el);
      return;
    }
    focusPending.current = true;
    setKeyCell(cell);
    // A row that isn't drawn the table scrolls to; a drawn one scrolls as its cell takes the focus
    const drawn = scrollerRef.current?.querySelector(
      `td[data-row="${cell.rowIdx}"]`
    );
    if (cell.rowIdx >= 0 && !drawn) {
      virtuosoRef.current?.scrollIntoView({
        index: cell.rowIdx,
        // It scrolls by the rows' measures, which can leave the cell a little short
        done: () => {
          const el = scrollerRef.current?.querySelector<HTMLElement>(
            `[data-row="${cell.rowIdx}"][data-col="${cell.colIdx}"]`
          );
          if (el && document.activeElement === el) focusCell(el);
        },
      });
    }
  };

  /** The cell a click or a key starts on, kept as the keyboard's */
  const keepCell = useCallback((rowIdx: number, colIdx: number) => {
    focusPending.current = false;
    setKeyCell((cell) =>
      cell?.rowIdx === rowIdx && cell.colIdx === colIdx
        ? cell
        : { rowIdx, colIdx }
    );
  }, []);

  /** The arrows, Home, End, Page Up and Page Down move the keyboard's cell; Enter or Space selects */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const cell = target.closest<HTMLElement>('[data-row]');
    if (!cell || !e.currentTarget.contains(cell)) return;
    // From the keyboard's cell, which a key pressed again before the next row is drawn is ahead of
    // the focus on
    const rowIdx = activeCell?.rowIdx ?? Number(cell.dataset.row);
    const colIdx = activeCell?.colIdx ?? Number(cell.dataset.col);
    // Ctrl or ⌘ goes with Home and End, to the table's first or last row. Otherwise, with Ctrl, ⌘
    // or Alt, a key is the browser's, such as Alt + ← for Back
    if (e.key === 'Home' || e.key === 'End' ? e.altKey : withBrowserModifier(e)) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      keepCell(rowIdx, colIdx);
      if (rowIdx < 0) {
        selectColumn(colIdx);
      } else {
        rangeAnchor.current = { rowIdx, colIdx };
        selectCell(rowIdx, colIdx);
      }
      return;
    }
    let next = cellAfterKey(
      e.key,
      { rowIdx, colIdx },
      shownColumns,
      rowCount,
      e.ctrlKey || e.metaKey
    );
    if (!next) return;
    e.preventDefault();
    if (selectionType === 'range' && e.shiftKey && rowIdx >= 0) {
      // Shift extends a range from where it started, in the rows
      next = { ...next, rowIdx: Math.max(next.rowIdx, 0) };
      const anchor = rangeAnchor.current ?? { rowIdx, colIdx };
      rangeAnchor.current = anchor;
      onSelect?.({
        startRow: Math.min(anchor.rowIdx, next.rowIdx),
        startCol: Math.min(anchor.colIdx, next.colIdx),
        endRow: Math.max(anchor.rowIdx, next.rowIdx),
        endCol: Math.max(anchor.colIdx, next.colIdx),
      });
    } else {
      rangeAnchor.current = null;
    }
    moveTo(next);
  };

  /** The scroll area, a Tab stop while the keyboard's cell has scrolled away, gives the focus to a row in view */
  const onViewportFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || activeCell === undefined) return;
    const head = e.currentTarget.querySelector('thead');
    const top = head?.getBoundingClientRect().bottom ?? 0;
    const inView = [
      ...e.currentTarget.querySelectorAll<HTMLElement>(
        `td[data-col="${activeCell.colIdx}"]`
      ),
    ].find((td) => td.getBoundingClientRect().bottom > top);
    if (!inView) return;
    focusPending.current = true;
    setKeyCell({ rowIdx: Number(inView.dataset.row), colIdx: activeCell.colIdx });
  };

  return {
    activeCell,
    activeDrawn,
    activeRef,
    keepCell,
    onKeyDown,
    onViewportFocus,
    virtuosoRef,
    scrollerRef,
  };
}
