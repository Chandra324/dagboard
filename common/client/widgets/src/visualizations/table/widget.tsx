import { useEffect, useRef } from 'react';
import { normalizeStringMap } from '@microquant/model/core/custom/ScalarMapInput/utils/normalize';
import {
  cleanScalarMap,
  parseAndValidateScalarMap,
} from '@microquant/model/core/custom/ScalarMapInput/utils/parse';
import { isEqual } from 'lodash-es';

import Table, {
  type CoordinateRange,
} from '../../shared/custom/CustomTableWidget.tsx';
import {
  coordinatesOf,
  emptyTableSelection,
  rangesOf,
  selectedValuesOf,
  useSelectionFollowsTable,
  useTableSelectionReset,
} from '../../shared/utils/table-selection.ts';
import { tableSelectionModeToSelectionType } from '../../shared/utils/table-selection-mode-to-hover-type.ts';
import type {
  DataframeSelectionMode,
  TableVizWidgetProps,
} from './config.ts';

export default function TableWidget({
  inputs: { '': table },
  outputs,
  settings: {
    'Column Formats': serializedColumnFormats,
    'Selection Mode': selectionMode,
    'Hide Columns': hideColumns,
    'Heatmap Columns': heatmapColumns,
    'Table-Wide Heatmap Scale': tableWideHeatmapScale,
  },
  onWidgetUpdate,
}: TableVizWidgetProps) {
  const columnFormats = cleanScalarMap(
    parseAndValidateScalarMap(normalizeStringMap(serializedColumnFormats))
  ) as [string, string][];
  const selectionModeRef = useRef(selectionMode);
  const selectionType = tableSelectionModeToSelectionType(
    selectionMode as DataframeSelectionMode
  );

  // check if slot == '' && item.name== undefined because for single slot items, DAG doesn't return a name
  const selectedCellCoordinates = outputs['Selected Coordinates'];
  const selectedCoordinateRanges = rangesOf(selectedCellCoordinates);

  useEffect(() => {
    if (selectionModeRef.current !== selectionMode) {
      selectionModeRef.current = selectionMode;
      // clear selection when selection mode changes
      onWidgetUpdate?.({
        ...outputs,
        ...emptyTableSelection(table),
      });
    }
  }, [selectionMode, onWidgetUpdate, table, outputs]);

  // The dagboard can clear the selection, and its highlight with it, as a brick that can't use it
  // offers
  useTableSelectionReset(() =>
    onWidgetUpdate?.({ ...outputs, ...emptyTableSelection(table) })
  );
  // New data keeps the cells highlighted, and sends their new values
  useSelectionFollowsTable(table, selectionMode, outputs, onWidgetUpdate);

  const onSelect = (coordinateRange: CoordinateRange) => {
    const coordinateRanges: CoordinateRange[] = [];
    if (
      selectionMode === 'cell' ||
      selectionMode === 'single-col' ||
      selectionMode === 'single-row' ||
      selectionMode === 'range'
    ) {
      // ^^ single select ^^
      const currentSelectionFound = selectedCoordinateRanges.some(
        (selectedCoordinateRange) =>
          isEqual(selectedCoordinateRange, coordinateRange)
      );
      // toggle selection
      if (!currentSelectionFound) {
        coordinateRanges.push(coordinateRange);
      }
    } else {
      // ^^ multi select ^^
      let currentSelectionFound = false;
      // toggle selection
      selectedCoordinateRanges.forEach((selectedCellCoordinates) => {
        if (isEqual(selectedCellCoordinates, coordinateRange)) {
          // deselect
          currentSelectionFound = true;
        } else {
          coordinateRanges.push(selectedCellCoordinates);
        }
      });
      if (!currentSelectionFound) {
        coordinateRanges.push(coordinateRange);
      }
    }
    onWidgetUpdate?.({
      ...outputs,
      'Selected Coordinates': coordinatesOf(coordinateRanges),
      'Selected Values': selectedValuesOf(table, selectionMode, coordinateRanges),
    });
  };

  return (
    <Table
      table={table}
      selectionType={selectionType}
      hiddenColumns={[...hideColumns]}
      heatmapColumns={[...heatmapColumns]}
      tableWideHeatmapScale={!!tableWideHeatmapScale}
      columnFormats={columnFormats}
      selectedCoordinateRanges={selectedCoordinateRanges}
      onSelect={onSelect}
      height="100%"
    />
  );
}
