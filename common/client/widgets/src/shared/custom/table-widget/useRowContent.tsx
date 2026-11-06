import { useCallback } from 'react';
import { Table as MantineTable, Text } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import CustomSparkline from '@microquant/ui-kit/core/custom/CustomSparkline.tsx';

import { getBwContrast } from '../../utils/colors-util.ts';
import { cellContent, columnFormatOf, isSparkFormat } from './cell-content.ts';
import { cellHovered, inAnyRange, selectedClasses } from './highlight.ts';
import type { TableClasses, TableCx } from './table-styles.ts';
import type {
  Cell,
  CoordinateRange,
  Hover,
  SelectionType,
} from './table-types.ts';
import { useCellPress } from './useCellPress.ts';
import type { HeatmapColors } from './useHeatmapColors.ts';

interface RowContentOptions {
  table: TableType;
  hiddenColumns: string[] | undefined;
  columnFormats: [string, string][] | undefined;
  selectionType: SelectionType;
  selectedCoordinateRanges: CoordinateRange[] | undefined;
  onSelect: ((coordinateRange: CoordinateRange) => void) | undefined;
  rowCount: number;
  heatmapColors: HeatmapColors;
  sparklineColor: string | undefined;
  hover: Hover | null;
  setHover: (hover: Hover | null) => void;
  activeCell: Cell | undefined;
  activeRef: (el: HTMLTableCellElement | null) => void;
  keepCell: (rowIdx: number, colIdx: number) => void;
  selectCell: (rowIdx: number, colIdx: number) => void;
  classes: TableClasses;
  cx: TableCx;
}

/**
 * A row's cells, by the row's index, which the table calls for the rows in view: each cell in
 * its column's format and heatmap colour, lit up as the pointer and the selection have it
 */
export function useRowContent({
  table,
  hiddenColumns,
  columnFormats,
  selectionType,
  selectedCoordinateRanges,
  onSelect,
  rowCount,
  heatmapColors,
  sparklineColor,
  hover,
  setHover,
  activeCell,
  activeRef,
  keepCell,
  selectCell,
  classes,
  cx,
}: RowContentOptions) {
  const { pressed, onCellMouseDown, onCellMouseUp } = useCellPress({
    selectionType,
    onSelect,
    keepCell,
    selectCell,
  });

  const {
    indexRow,
    hoveredTitle,
    hoveredCell,
    selectedCell,
    selectedColumnCell,
    selectedRowCell,
  } = classes;

  return useCallback(
    (rowIdx: number) => {
      return (
        <>
          {table.map((col, colIdx) => {
            if (
              hiddenColumns != undefined &&
              hiddenColumns?.indexOf(col.name) != -1
            ) {
              return null;
            }
            const isSelected = inAnyRange(
              selectedCoordinateRanges,
              rowIdx,
              colIdx
            );
            const columnFormat = columnFormatOf(columnFormats, col.name);
            const color = heatmapColors[colIdx]?.[rowIdx];
            const content = cellContent(col, col.values[rowIdx], columnFormat);
            const highlight = cellHovered(
              hover,
              selectionType,
              table,
              col,
              { rowIdx, colIdx },
              pressed.current
            );
            const isActive =
              activeCell?.rowIdx === rowIdx && activeCell.colIdx === colIdx;
            return (
              <MantineTable.Td
                key={colIdx}
                data-row={rowIdx}
                data-col={colIdx}
                tabIndex={isActive ? 0 : -1}
                ref={isActive ? activeRef : undefined}
                aria-selected={onSelect ? isSelected : undefined}
                style={{
                  backgroundColor: color?.hex(),
                  color: color == undefined ? undefined : getBwContrast(color),
                }}
                className={cx(
                  col.isIndex ? indexRow : undefined,
                  highlight === 'title'
                    ? hoveredTitle
                    : highlight === 'cell'
                      ? hoveredCell
                      : undefined,
                  ...(isSelected
                    ? selectedClasses(
                        { selectedCell, selectedColumnCell, selectedRowCell },
                        selectionType,
                        rowIdx,
                        rowCount
                      )
                    : [])
                )}
                onMouseDown={(e) => onCellMouseDown(e, rowIdx, colIdx)}
                onMouseUp={(e) => onCellMouseUp(e, rowIdx, colIdx)}
                onMouseOver={() => {
                  setHover({
                    rowIdx,
                    colIdx: col?.isIndex ? null : colIdx,
                  });
                }}
                onMouseOut={() => {
                  setHover(null);
                }}
              >
                {isSparkFormat(columnFormat) ? (
                  <CustomSparkline
                    data={content as string}
                    variant={columnFormat}
                    color={sparklineColor}
                  />
                ) : (
                  <Text size="sm" lineClamp={1}>{`${content}`}</Text>
                )}
              </MantineTable.Td>
            );
          })}
        </>
      );
    },
    [
      indexRow,
      hoveredTitle,
      hoveredCell,
      selectedCell,
      selectedColumnCell,
      selectedRowCell,
      cx,
      heatmapColors,
      sparklineColor,
      pressed,
      table,
      hiddenColumns,
      columnFormats,
      selectedCoordinateRanges,
      onSelect,
      hover,
      selectionType,
      rowCount,
      activeCell?.rowIdx,
      activeCell?.colIdx,
      activeRef,
      keepCell,
      selectCell,
      onCellMouseDown,
      onCellMouseUp,
      setHover,
    ]
  );
}
