import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeStringMap } from '@microquant/model/core/custom/ScalarMapInput/utils/normalize';
import {
  cleanScalarMap,
  parseAndValidateScalarMap,
} from '@microquant/model/core/custom/ScalarMapInput/utils/parse';
import { formatLocale } from '@microquant/model/core/i18n/locale';
import { cellTimeText } from '@microquant/model/core/utils/date-utils';
import type {
  AnyColumnType,
  ColumnType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';
import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
  type FirstDataRenderedEvent,
  type GetRowIdParams,
  type GridApi,
  type GridReadyEvent,
  type RowSelectionOptions,
  type StateUpdatedEvent,
} from 'ag-grid-community';
import { AgGridReact } from 'ag-grid-react';
import type { Color } from 'chroma-js';

import { useChartLook } from '../../shared/chart-theme.ts';
import type { CoordinateRange } from '../../shared/custom/CustomTableWidget.tsx';
import { PrintTable } from '../../shared/custom/PrintTable.tsx';
import useAgGridTheme from '../../shared/hooks/useAgGridTheme.ts';
import { useInReport } from '../../shared/report-layout.ts';
import {
  columnIds,
  fileText,
  formatNumber,
} from '../../shared/utils/col-utils.ts';
import { numberText } from '@microquant/ui-kit/core/utils/typed-number.ts';
import { getBwContrast } from '../../shared/utils/colors-util.ts';
import {
  computeHeatmapColorsByIndex,
  parseHeatmapSpecs,
  resolveHeatmapSpecs,
} from '../../shared/utils/heatmap-utils.ts';
import {
  emptyTableSelection,
  useSelectionFollowsTable,
  useTableSelectionReset,
} from '../../shared/utils/table-selection.ts';
import type { DataframeSelectionMode } from '../table/config.ts';
import type { TableVizWidgetProps } from './config.ts';

ModuleRegistry.registerModules([AllCommunityModule]);

/**
 * A number cell's value to sort by, or null for a missing one. A float column holds NaN and the
 * infinities as the text protobuf JSON writes them: 'NaN', 'Infinity' and '-Infinity'.
 */
const sortNumber = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/** Where a number cell sorts going up: a missing one first, then NaN, then the numbers */
const sortRank = (value: number | null) =>
  value === null ? 0 : Number.isNaN(value) ? 1 : 2;

/**
 * Compares two cells of a number column, so that it sorts by number: missing cells first going
 * up, then NaN, then the numbers from -Infinity to Infinity. AG Grid's own comparator finds NaN
 * neither above nor below any number, which leaves the rows around a NaN out of order.
 */
export function compareNumbers(a: unknown, b: unknown): number {
  const x = sortNumber(a);
  const y = sortNumber(b);
  const rank = sortRank(x) - sortRank(y);
  if (rank !== 0 || sortRank(x) < 2) return rank;
  return x! < y! ? -1 : x! > y! ? 1 : 0;
}

/**
 * A comparator of a text column's cells in `locale`'s alphabetical order, ignoring case and
 * accents before it looks at them, so that "apple" comes before "Banana" and "Émile" before
 * "Zoe". Missing cells come first going up. AG Grid's own comparator compares the characters'
 * codes, which puts every capital before every lowercase letter and accented letters after "z".
 */
export function textComparator(locale: string) {
  const collator = new Intl.Collator(locale);
  return (a: unknown, b: unknown): number => {
    const x = a === null || a === undefined;
    const y = b === null || b === undefined;
    if (x || y) return Number(y) - Number(x);
    return collator.compare(String(a), String(b));
  };
}

/** What the grid shows: its rows after its filter and sort, and its displayed columns, in order. */
interface GridOrder {
  /** The table's row of each row shown */
  rows: number[];
  /** The table's column of each column shown */
  columns: number[];
}

/** The rows and columns `api`'s grid shows, as the table's indexes. */
function gridOrder(api: GridApi): GridOrder {
  const rows: number[] = [];
  api.forEachNodeAfterFilterAndSort((node) => {
    if (node.data) rows.push(Number(node.data.__rowIdx));
  });
  const columns = api
    .getAllDisplayedColumns()
    .map((column) => column.getColDef().context as number)
    .filter((colIdx) => colIdx !== undefined);
  return { rows, columns };
}

/**
 * The table as a print shows it in the grid's `order`: its columns in the grid's order, with their
 * heatmap colours, and its rows in the grid's, as PrintTable takes them.
 */
function printedInOrder(
  table: TableType,
  heatmapColors: Record<number, (Color | undefined)[]>,
  order: GridOrder
) {
  return {
    table: order.columns.map((colIdx) => table[colIdx]!),
    heatmapColors: Object.fromEntries(
      order.columns.flatMap((colIdx, i) =>
        heatmapColors[colIdx] ? [[i, heatmapColors[colIdx]]] : []
      )
    ),
    rows: order.rows.map((index) => ({ index })),
  };
}

export default function AgGridWidget({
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
  const agGridTheme = useAgGridTheme();
  const inReport = useInReport();
  const look = useChartLook();
  // Its times are in the chosen time zone
  const localeChoice = useLocaleChoice();
  const { timeZone } = localeChoice;
  // Its text columns sort in the chosen format locale's order
  const compareTexts = useMemo(
    () => textComparator(formatLocale(localeChoice)),
    [localeChoice]
  );
  const columnFormats = cleanScalarMap(
    parseAndValidateScalarMap(normalizeStringMap(serializedColumnFormats))
  ) as [string, string][];
  const selectionModeRef = useRef(selectionMode);

  const specs = useMemo(
    () => parseHeatmapSpecs(heatmapColumns, table),
    [heatmapColumns, table]
  );
  const idxSpecs = useMemo(
    () => resolveHeatmapSpecs(specs, table),
    [specs, table]
  );

  // The Graph Heatmap Colors run from the low values' to the high ones', as the charts read them
  const lowMidHigh = look.colorAxis;

  const heatmapColorsByColIdx = useMemo(
    () =>
      computeHeatmapColorsByIndex(
        idxSpecs,
        table,
        lowMidHigh,
        !!tableWideHeatmapScale
      ),
    [idxSpecs, table, lowMidHigh, tableWideHeatmapScale]
  );

  // A row holds each cell by its column's index, so that two columns of the same name keep their
  // own values, and the grid knows each column by an id of its own
  const colIds = useMemo(() => columnIds(table), [table]);
  const columnDefs: ColDef[] = useMemo(
    () =>
      table.map((col, colIdx) => {
        const format = columnFormats.find(([name]) => name === col.name)?.[1];

        return {
          colId: colIds[colIdx],
          headerName: col.name,
          // Its column in the table, which a print reads back in the grid's order
          context: colIdx,
          hide: hideColumns.includes(col.name),
          cellStyle: (params) => {
            const colors = heatmapColorsByColIdx[colIdx];
            if (!colors) return undefined;

            // The colours are by data row, which a sort moves on the screen
            const chromaColor = colors[Number(params.data.__rowIdx)];
            // A missing element's cell is uncoloured
            if (!chromaColor) return undefined;
            const hex = chromaColor.hex();
            return {
              backgroundColor: hex,
              color: getBwContrast(chromaColor),
              textTransform: 'none',
            };
          },
          // The grid sorts on the raw number or date, and shows it formatted
          valueGetter: (params) => params.data[colIdx],
          comparator:
            col.type === 'int' || col.type === 'float'
              ? compareNumbers
              : col.type === 'str'
                ? compareTexts
                : undefined,
          valueFormatter: (params) => {
            const raw = params.value;

            // A missing element is a blank cell, which numeral would print as 0
            if (raw === null || raw === undefined) {
              return '';
            }

            if (col.type === 'bytes') {
              return fileText(raw);
            }

            if (col.type === 'date' || col.type === 'datetime') {
              return cellTimeText(raw, format, col.type);
            }

            if (
              format != null &&
              (col.type === 'int' || col.type === 'float')
            ) {
              return formatNumber(raw, format);
            }

            return typeof raw === 'number' ? numberText(raw) : String(raw);
          },
        };
      }),
    [
      table,
      colIds,
      heatmapColorsByColIdx,
      hideColumns,
      columnFormats,
      timeZone,
      compareTexts,
    ]
  );
  // A table with no columns has no rows, which the grid shows as such: with no rows at all, it
  // would show that it's loading
  const rowData = useMemo(
    () =>
      (table[0]?.values ?? []).map((_, rowIdx) => {
        const row: Record<string, unknown> = { __rowIdx: rowIdx.toString() };
        table.forEach((col, colIdx) => {
          row[colIdx] = col.values[rowIdx];
        });
        return row;
      }),
    [table]
  );

  const rowSelection: RowSelectionOptions = useMemo(() => {
    let mode: RowSelectionOptions['mode'];

    switch (selectionMode) {
      case 'single-row':
        mode = 'singleRow';
        break;
      case 'multiple-rows':
        mode = 'multiRow';
        break;
      default:
        mode = 'singleRow';
    }

    return {
      mode,
    };
  }, [selectionMode]);

  const getRowId = useCallback((params: GetRowIdParams) => {
    return params.data.__rowIdx;
  }, []);

  const initialIds = useMemo(() => {
    const starts = outputs?.['Selected Coordinates']?.[0]?.values as number[];
    const ends = outputs?.['Selected Coordinates']?.[2]?.values as number[];

    return (starts || [])
      .map((r, i) => (r === ends[i] ? String(r) : null))
      .filter((x): x is string => x !== null);
  }, [outputs]);

  const onFirstDataRendered = useCallback(
    (e: FirstDataRenderedEvent) => {
      initialIds.forEach((id) => {
        const node = e.api.getRowNode(id);
        if (node) {
          node.setSelected(true, false);
        }
      });
    },
    [initialIds]
  );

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

  const handleStateUpdated = useCallback(
    (event: StateUpdatedEvent) => {
      if (!event.sources.includes('rowSelection')) {
        return;
      }

      // The grid gives no row selection once its last row is deselected
      const selectedIds = event.state.rowSelection ?? [];

      if (!Array.isArray(selectedIds)) {
        return;
      }

      const rowIdToCoordinateRange = (rowId: string): CoordinateRange => {
        const rowIndex = Number(rowId);
        return {
          startRow: rowIndex,
          endRow: rowIndex,
          startCol: 0,
          endCol: table.length - 1,
        };
      };

      const coordinateRanges: CoordinateRange[] = selectedIds.map(
        rowIdToCoordinateRange
      );

      const selectedDataFrame: TableType = [];
      switch (selectionMode as DataframeSelectionMode) {
        case 'single-row':
        case 'multiple-rows': {
          const rowSet = new Set<number>();
          coordinateRanges.forEach((cr) => {
            for (let i = cr.startRow; i <= cr.endRow; i++) {
              rowSet.add(i);
            }
          });
          const rows = Array.from(rowSet).sort((a, b) => a - b);
          for (const col of table) {
            selectedDataFrame.push({
              ...col,
              values: rows.map((ri) => col.values[ri]),
            } as AnyColumnType);
          }
          break;
        }
        case 'cell':
        case 'range': {
          const rowSet = new Set<number>();
          const colSet = new Set<number>();
          for (const cr of coordinateRanges) {
            for (let r = cr.startRow; r <= cr.endRow; r++) rowSet.add(r);
            for (let c = cr.startCol; c <= cr.endCol; c++) colSet.add(c);
          }
          if (colSet.size && rowSet.size) {
            const rows = Array.from(rowSet).sort((a, b) => a - b);
            for (let ci = 0; ci < table.length; ci++) {
              const col = table[ci]!;
              if (col.isIndex || colSet.has(ci)) {
                selectedDataFrame.push({
                  ...col,
                  values: rows.map((r) => col.values[r]),
                } as AnyColumnType);
              }
            }
          }
          break;
        }
        case 'single-col':
        case 'multiple-cols': {
          const colSet = new Set<number>();
          for (const cr of coordinateRanges) {
            for (let c = cr.startCol; c <= cr.endCol; c++) colSet.add(c);
          }
          if (colSet.size) {
            for (let ci = 0; ci < table.length; ci++) {
              const col = table[ci]!;
              if (col.isIndex || colSet.has(ci)) selectedDataFrame.push(col);
            }
          }
          break;
        }
      }

      const coordinateTable: TableType = [
        { type: 'int', name: 'Start Row', values: [] },
        { type: 'int', name: 'Start Col', values: [] },
        { type: 'int', name: 'End Row', values: [] },
        { type: 'int', name: 'End Col', values: [] },
      ];
      for (const cr of coordinateRanges) {
        (coordinateTable[0]! as ColumnType<'int'>).values.push(cr.startRow);
        (coordinateTable[1]! as ColumnType<'int'>).values.push(cr.startCol);
        (coordinateTable[2]! as ColumnType<'int'>).values.push(cr.endRow);
        (coordinateTable[3]! as ColumnType<'int'>).values.push(cr.endCol);
      }

      onWidgetUpdate?.({
        ...outputs,
        'Selected Coordinates': coordinateTable,
        'Selected Values': selectedDataFrame,
      });
    },
    [table, selectionMode, onWidgetUpdate, outputs]
  );

  // The grid's sort, filter and column order, which a print follows. While the widget is drawn
  // for print, each change to them draws the printed table again
  const gridApi = useRef<GridApi | null>(null);
  const [orderChanges, setOrderChanges] = useState(0);
  const inReportRef = useRef(inReport);
  inReportRef.current = inReport;
  const onGridReady = useCallback((e: GridReadyEvent) => {
    gridApi.current = e.api;
    if (inReportRef.current) setOrderChanges((n) => n + 1);
  }, []);
  const onOrderChanged = useCallback(() => {
    if (inReportRef.current) setOrderChanges((n) => n + 1);
  }, []);
  // The dagboard can clear the selection, as a brick that can't use it offers: the grid deselects
  // its rows, which sends the empty selection
  useTableSelectionReset(() => gridApi.current?.deselectAll());
  // New data keeps the rows selected, and sends their new values
  useSelectionFollowsTable(table, selectionMode, outputs, onWidgetUpdate);
  const printed = useMemo(() => {
    const api = gridApi.current;
    return inReport && api && !api.isDestroyed()
      ? printedInOrder(table, heatmapColorsByColIdx, gridOrder(api))
      : undefined;
    // orderChanges stands for the grid's order, which the api reads
  }, [inReport, table, heatmapColorsByColIdx, orderChanges]);

  const grid = (
    <AgGridReact
      getRowId={getRowId}
      onGridReady={onGridReady}
      onModelUpdated={onOrderChanged}
      onDisplayedColumnsChanged={onOrderChanged}
      rowData={rowData}
      columnDefs={columnDefs}
      theme={agGridTheme}
      rowSelection={rowSelection}
      onStateUpdated={handleStateUpdated}
      onFirstDataRendered={onFirstDataRendered}
    />
  );
  // A print prints every row, which the grid draws only as it scrolls. The grid stays
  // mounted when a print starts, so it keeps its state
  return (
    <>
      <div className="report-screen-only" style={{ height: '100%' }}>
        {grid}
      </div>
      {inReport &&
        (printed ? (
          <PrintTable
            table={printed.table}
            rows={printed.rows}
            columnFormats={columnFormats}
            heatmapColors={printed.heatmapColors}
          />
        ) : (
          <PrintTable
            table={table}
            hiddenColumns={hideColumns}
            columnFormats={columnFormats}
            heatmapColors={heatmapColorsByColIdx}
          />
        ))}
    </>
  );
}
