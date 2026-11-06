import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import type {
  AnyColumnType,
  ColumnType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

import type { TableVizWidgetProps } from './config.ts';
import { groupKey } from './groups.ts';

type Outputs = TableVizWidgetProps['outputs'];

/** The Selection Mode setting: only a single row selects anything yet. */
export type SelectionMode = TableVizWidgetProps['settings']['Selection Mode'];

/** A row of the table, as its selection reads it. */
export interface SelectableRow {
  /** The column a group's row groups by, and undefined for a data row. */
  groupingColumnId?: string;
  /** A group's row id, such as `Region:Europe>Country:France`. */
  id: string;
  /** A data row's index in the table. */
  index: number;
}

/** The outputs with nothing selected. */
export function clearedSelection(outputs: Outputs): Outputs {
  return {
    ...outputs,
    'Selected Coordinates': [],
    'Selected Values': [],
  };
}

/**
 * The row id of the group that Selected Values hold, which will look like `fund:XYZ>manager:ABC`:
 * each of the groups by the value of its column, but for those whose column holds its default, as
 * the levels below the selected group do.
 */
export function selectedGroupRowId(
  drawnGrouping: readonly string[],
  selectedValues: TableType
): string {
  const rowIdParts: string[] = [];
  for (const group of drawnGrouping) {
    const col = selectedValues.find(
      (col) =>
        col.name === group &&
        col.values[0] !== generateDefault(col.type, 'scalar')
    );
    if (col) {
      rowIdParts.push(`${group}:${groupKey(col.type, col.values[0])}`);
    }
  }
  return rowIdParts.join('>');
}

/**
 * Whether the outputs select `row`: a data row by the coordinates of its index, and a group's row,
 * which has no coordinates, by its values.
 */
export function isRowSelected(
  row: SelectableRow,
  selectionMode: SelectionMode,
  outputs: Outputs,
  drawnGrouping: readonly string[]
): boolean {
  // The other selection modes select nothing yet
  if (selectionMode !== 'single-row') {
    return false;
  }
  const selectedCoordinates = outputs['Selected Coordinates'];
  const selectedValues = outputs['Selected Values'];
  if (row.groupingColumnId) {
    return (
      (selectedCoordinates === undefined || selectedCoordinates.length === 0) &&
      !!selectedValues &&
      selectedValues.length > 0 &&
      row.id === selectedGroupRowId(drawnGrouping, selectedValues)
    );
  }
  if (selectedCoordinates && selectedCoordinates.length === 4) {
    const startRowCol =
      (selectedCoordinates[0] as ColumnType<'int'>).values[0] ?? -1;
    const endRowCol =
      (selectedCoordinates[2] as ColumnType<'int'>).values[0] ?? -1;
    return row.index >= startRowCol && row.index <= endRowCol;
  }
  return false;
}

/**
 * Whether a group's row that groups by `groupingColumnId` has its own value in `column`: its own
 * grouping column and those of the groups it's in.
 */
function isGroupColumn(
  drawnGrouping: readonly string[],
  groupingColumnId: string,
  column: string
): boolean {
  const level = drawnGrouping.indexOf(column);
  return level !== -1 && drawnGrouping.indexOf(groupingColumnId, level) !== -1;
}

/**
 * The Selected Values of a group's row: in its own grouping column and those of the groups it's
 * in, the values of its first data row, `firstRow`, and in the others, their column's default.
 */
export function groupSelection(
  unfilteredTable: TableType,
  drawnGrouping: readonly string[],
  groupingColumnId: string,
  firstRow: number,
  selectionMode: SelectionMode
): TableType {
  // The other selection modes select nothing yet
  if (selectionMode !== 'single-row') {
    return [];
  }
  return unfilteredTable.map(
    (col) =>
      ({
        ...col,
        values: [
          isGroupColumn(drawnGrouping, groupingColumnId, col.name)
            ? col.values[firstRow]
            : generateDefault(col.type, 'scalar'),
        ],
      }) as AnyColumnType
  );
}

/** The Selected Values and Selected Coordinates of the data row at `rowIndex`: the whole row. */
export function rowSelection(
  unfilteredTable: TableType,
  rowIndex: number,
  selectionMode: SelectionMode
): { values: TableType; coordinates: TableType } {
  const values: TableType = [];
  const coordinates: TableType = [
    { type: 'int', name: 'Start Row', values: [] },
    { type: 'int', name: 'Start Col', values: [] },
    { type: 'int', name: 'End Row', values: [] },
    { type: 'int', name: 'End Col', values: [] },
  ];
  // The other selection modes select nothing yet
  if (selectionMode === 'single-row') {
    for (const col of unfilteredTable) {
      values.push({ ...col, values: [col.values[rowIndex]] } as AnyColumnType);
    }
    addCoordinateRange(
      coordinates,
      rowIndex,
      0,
      rowIndex,
      unfilteredTable.length - 1
    );
  }
  return { values, coordinates };
}

function addCoordinateRange(
  coordinateRangeTable: TableType,
  rowStartIdx: number,
  colStartIdx: number,
  rowEndIdx: number,
  colEndIdx: number
) {
  (coordinateRangeTable[0]! as ColumnType<'int'>).values.push(rowStartIdx);
  (coordinateRangeTable[1]! as ColumnType<'int'>).values.push(colStartIdx);
  (coordinateRangeTable[2]! as ColumnType<'int'>).values.push(rowEndIdx);
  (coordinateRangeTable[3]! as ColumnType<'int'>).values.push(colEndIdx);
}
