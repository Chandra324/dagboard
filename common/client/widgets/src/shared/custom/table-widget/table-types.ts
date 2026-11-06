/**
 * What a click on the table selects: a cell, a whole column or row, or a range of cells.
 * 'default' selects a cell, except on a header, where it selects the column, and on a row's
 * index, where it selects the row.
 */
export type SelectionType = 'default' | 'cell' | 'column' | 'row' | 'range';

/** A block of the table's cells, from its first row and column to its last, both included */
export interface CoordinateRange {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
}

/** A cell of the table, by its row and its column in the table: a row of -1 is the header's */
export interface Cell {
  rowIdx: number;
  colIdx: number;
}

/**
 * Where the pointer is: a header has no row, and a row's index cell has no column, so that
 * the whole column or row lights up
 */
export interface Hover {
  rowIdx: number | null;
  colIdx: number | null;
}
