import { useCallback } from 'react';
import { Table as MantineTable, rem, Text } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { headerHovered, headerSelected } from './highlight.ts';
import type { TableClasses, TableCx } from './table-styles.ts';
import type {
  Cell,
  CoordinateRange,
  Hover,
  SelectionType,
} from './table-types.ts';

interface HeaderContentOptions {
  table: TableType;
  hiddenColumns: string[] | undefined;
  selectionType: SelectionType;
  selectedCoordinateRanges: CoordinateRange[] | undefined;
  onSelect: ((coordinateRange: CoordinateRange) => void) | undefined;
  rowCount: number;
  hover: Hover | null;
  setHover: (hover: Hover | null) => void;
  activeCell: Cell | undefined;
  activeRef: (el: HTMLTableCellElement | null) => void;
  keepCell: (rowIdx: number, colIdx: number) => void;
  selectColumn: (colIdx: number) => void;
  classes: TableClasses;
  cx: TableCx;
}

/** The header's row, which the table keeps at the top as it scrolls: a click on a header selects its column */
export function useHeaderContent({
  table,
  hiddenColumns,
  selectionType,
  selectedCoordinateRanges,
  onSelect,
  rowCount,
  hover,
  setHover,
  activeCell,
  activeRef,
  keepCell,
  selectColumn,
  classes,
  cx,
}: HeaderContentOptions) {
  return useCallback(() => {
    return (
      <MantineTable.Tr aria-rowindex={1}>
        {table.map((col, colIdx) => {
          // A blank name keeps the row's height, should it be the only column
          const header = col.name === '' ? ' ' : col.name;
          if (
            hiddenColumns != undefined &&
            hiddenColumns?.indexOf(header) != -1
          ) {
            return null;
          }
          const className = headerHovered(
            hover,
            selectionType,
            table,
            col,
            colIdx
          )
            ? classes.hoveredTitle
            : undefined;
          const isActive =
            activeCell?.rowIdx === -1 && activeCell.colIdx === colIdx;
          const isSelected = headerSelected(
            selectionType,
            selectedCoordinateRanges,
            colIdx,
            rowCount
          );
          return (
            <MantineTable.Th
              key={header + colIdx}
              className={cx(className)}
              data-row={-1}
              data-col={colIdx}
              tabIndex={isActive ? 0 : -1}
              ref={isActive ? activeRef : undefined}
              aria-selected={
                onSelect && isSelected !== undefined ? isSelected : undefined
              }
              onClick={() => {
                keepCell(-1, colIdx);
                selectColumn(colIdx);
              }}
              onMouseOver={() => {
                setHover({ rowIdx: null, colIdx: colIdx });
              }}
              onMouseOut={() => {
                setHover(null);
              }}
            >
              <Text size="sm" lineClamp={1} miw={rem(70)}>{`${header}`}</Text>
            </MantineTable.Th>
          );
        })}
      </MantineTable.Tr>
    );
  }, [
    classes.hoveredTitle,
    hover,
    selectionType,
    table,
    hiddenColumns,
    cx,
    onSelect,
    rowCount,
    activeCell?.rowIdx,
    activeCell?.colIdx,
    activeRef,
    keepCell,
    selectColumn,
    selectedCoordinateRanges,
    setHover,
  ]);
}
