import type { MantineTheme } from '@mantine/core';
import type {
  AnyColumnType,
  ScalarType,
  ScalarTypeValues,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { RenderingError } from '@microquant/model/dashboards/types/RenderingError';
import type {
  ColumnState,
  TableCreatorState,
} from '@microquant/ui-kit/core/custom/CustomTableCreator/CustomTableCreator.tsx';

import { chartFormatGuidance, type ColumnsChart } from './chart-format.ts';

/** Throws what `chart` needs, as a RenderingError, where `dataframe` doesn't fit it. */
function assertFits(
  chart: ColumnsChart,
  dataframe: TableType,
  valueColName: string
) {
  const guidance = chartFormatGuidance(chart, dataframe, valueColName);
  if (guidance !== null) throw new RenderingError(guidance);
}

// from TableCreatorState to TableType
export const toTableType = ({
  data,
  columns,
}: TableCreatorState): TableType => {
  const table = columns.reduce(
    (acc: TableType, { name, dataType, isIndex, id }) => {
      const newCol: AnyColumnType = {
        name,
        type: dataType as ScalarType,
        isIndex,
        values: data.map((row) => row[id]),
      } as AnyColumnType;
      return [...acc, newCol];
    },
    [] as TableType
  );

  return table;
};

// from TableType to TableCreatorState

export const fromTableType = (table: TableType): TableCreatorState => {
  const columns: ColumnState[] = table.map(
    ({ name, type, isIndex }, index) => ({
      name,
      dataType: type,
      isIndex,
      id: `${name}${type}${index}`,
    })
  );

  const data =
    table[0]?.values.map((_, rowIndex) =>
      table.reduce(
        (acc, { name, type, values }, colIndex) => ({
          ...acc,
          [`${name}${type}${colIndex}`]: values[rowIndex],
        }),
        {}
      )
    ) || [];

  return { columns, data };
};

type FirstLevelNestedData = {
  id: string;
  name: string;
  custom?: {
    valueColName?: string;
  };
};

type MiddleLevelNestedData = {
  id: string;
  name: string;
  parent: string | null;
  custom?: {
    valueColName?: string;
  };
};

type LastLevelNestedData = {
  name: string;
  parent: string;
  value: number;
  custom?: {
    valueColName?: string;
    colorValueColName?: string;
    colorValue?: number;
  };
};

export type NestedData =
  | FirstLevelNestedData
  | MiddleLevelNestedData
  | LastLevelNestedData;

/**
 * How a chart names an index cell, such as cell-label.ts's `cellLabel`, which the widgets pass in
 * so that this module, which forms load too, stays without the date libraries.
 */
type CellLabel = (
  col: AnyColumnType | undefined,
  value: unknown
) => string;

/** A cell as plain text, and a missing one empty. */
const plainLabel: CellLabel = (_col, value) =>
  value === null || value === undefined ? '' : String(value);

/**
 * A cell's part of a node's id: a date as its time, so two that a label shows the same, such as
 * two datetimes in one second, keep separate ids.
 */
const keyOf = (value: unknown) =>
  value instanceof Date ? `${value.getTime()}` : String(value);

export function tableTypeToSunburstDataAndLevels(
  dataframe: TableType,
  valueColumnMap: { valueColName: string; colorValueColName: string },
  label: CellLabel = plainLabel
) {
  const indexCols = dataframe.filter((c) => c.isIndex);
  const dataCols = dataframe.filter((c) => !c.isIndex);

  const [level1Col, level2Col, level3Col] = indexCols;
  const valueCol = dataCols.find(
    (c) => c.name === valueColumnMap.valueColName
  )!;
  const colorCol = dataCols.find(
    (c) => c.name === valueColumnMap.colorValueColName
  );

  assertFits('sunburst', dataframe, valueColumnMap.valueColName);
  if (!valueCol || !level1Col) return { data: [], levels: [] };

  // ——— Level 1 (roots) ———
  const seenL1 = new Set<string>();
  const firstLevel = level1Col.values
    // A missing label has no node, so its rows are left out
    .filter((v1) => v1 != null)
    .reduce<
      { id: string; parent: ''; name: string; custom: { valueColName: string } }[]
    >(
      (acc, v1) => {
        const key1 = keyOf(v1);
        if (!seenL1.has(key1)) {
          seenL1.add(key1);
          acc.push({
            id: key1,
            parent: '',
            name: label(level1Col, v1),
            custom: { valueColName: valueCol.name },
          });
        }
        return acc;
      },
      []
    );

  // ——— Level 2 (children of level 1) ———
  const seenL2 = new Set<string>();
  const middleLevel = level1Col.values
    .map((v1, i) => {
      const key1 = keyOf(v1);
      const v2 = level2Col?.values[i];
      if (v1 == null || v2 == null) return null;
      const key2 = keyOf(v2);
      const id = `${key1}|${key2}`;
      if (seenL2.has(id)) return null;
      seenL2.add(id);
      return {
        id,
        parent: key1,
        name: label(level2Col, v2),
        custom: { valueColName: valueCol.name },
      };
    })
    .filter((x) => x !== null);

  // ——— Level 3 (leaf values) ———
  const seenL3 = new Set<string>();
  const lastLevel = level1Col.values
    .map((v1, i) => {
      const key1 = keyOf(v1);
      const v2 = level2Col?.values[i];
      const v3 = level3Col?.values[i];
      const rawValue = valueCol.values[i] as number | undefined;
      if (
        v1 == null ||
        v2 == null ||
        v3 == null ||
        rawValue == null ||
        isNaN(rawValue)
      )
        return null;

      const key2 = keyOf(v2);
      const key3 = keyOf(v3);
      const id = `${key1}|${key2}|${key3}`;
      if (seenL3.has(id)) return null;
      seenL3.add(id);

      return {
        id,
        parent: `${key1}|${key2}`,
        name: label(level3Col, v3),
        value: rawValue,
        custom: {
          valueColName: valueCol.name,
          colorValueColName: colorCol?.name,
          colorValue: colorCol?.values[i] as number | undefined,
        },
      };
    })
    .filter((x) => x !== null);

  const data = [...firstLevel, ...middleLevel, ...lastLevel];
  const levels = [
    {
      level: 1,
      levelIsConstant: false,
      dataLabels: {
        filter: {
          property: 'outerArcLength',
          operator: '>',
          value: 64,
        },
      },
    },
    {
      level: 2,
      colorByPoint: true,
      colorVariation: {
        key: 'brightness',
        to: -0.5,
      },
    },
    {
      level: 3,
      colorVariation: {
        key: 'brightness',
        to: 0.5,
      },
    },
  ];

  return { data, levels };
}

export function tableTypeToPieChartData(
  dataframe: TableType,
  valueColumnMap: {
    valueColName: string;
    colorValueColName: string;
  },
  label: CellLabel = plainLabel
) {
  const indexCols = dataframe.filter((col) => col.isIndex);
  const dataCols = dataframe.filter((col) => !col.isIndex);

  assertFits('pie', dataframe, valueColumnMap.valueColName);
  if (!indexCols[0] || !dataCols[0]) return [];

  const combinedIndexValues = indexCols[0].values.map((_, rowIndex) =>
    indexCols.map((col) => label(col, col.values[rowIndex])).join(', ')
  );

  const valueCol = dataCols.find(
    (col) => col.name === valueColumnMap.valueColName
  );
  const colorValueCol = dataCols.find(
    (col) => col.name === valueColumnMap.colorValueColName
  );

  if (!valueCol) return [];

  const data = valueCol.values
    .map((value, rowIndex) => ({
      name: combinedIndexValues[rowIndex % combinedIndexValues.length]!,
      y: value as number,
      custom: {
        row: rowIndex,
        valueColName: valueCol.name,
        colorValueColName: colorValueCol?.name,
        colorValue: colorValueCol
          ? (colorValueCol.values[rowIndex] as number)
          : undefined,
      },
    }))
    .filter((d) => d.y != null && !isNaN(d.y));

  const pieChartSeriesData = [
    {
      name: valueCol.name,
      data,
    },
  ];

  return pieChartSeriesData;
}

export function filterTableTypeByIndexes(
  dataframe: TableType,
  selectedIndexes: number[]
): TableType {
  return dataframe.map((col) => {
    return {
      ...col,
      values: col.values.filter((_, i) => selectedIndexes.includes(i)),
    } as AnyColumnType;
  });
}

/**
 * A node's size: 1 where it has none, and 0 where it's 0, such as a leaf's betweenness in a tree,
 * so that it's drawn the smallest, not the largest.
 */
const nodeSize = (size: unknown): number =>
  typeof size == 'number' && Number.isFinite(size) ? Math.abs(size) : 1;

export function tableTypeNodesToNetworkGraphData(
  dataframe: TableType,
  nodeSizeScaleFactor: number
) {
  const tableRows = tableTypeToRowArray(dataframe);

  const largestSize =
    tableRows?.reduce((acc, row) => {
      return Math.max(acc, nodeSize(row.size));
    }, 0) || 0;

  return tableRows
    ?.filter((node) => node.id != null)
    .map((node) => {
      return {
        id: node.id,
        name: node.id,
        color: node.color,

        marker: {
          radius:
            ((largestSize > 0 ? nodeSize(node.size) / largestSize : 0) + 1) *
            nodeSizeScaleFactor,
        },
        custom: {
          value: node.size,
        },
      };
    });
}

/**
 * An arc's weight as its width reads it, or undefined when it has none: a float column holds NaN
 * and the infinities as the text 'NaN', 'Infinity' and '-Infinity'
 */
const arcWeight = (weight: unknown): number | undefined =>
  typeof weight == 'number' && Number.isFinite(weight)
    ? Math.abs(weight)
    : undefined;

export function tableTypeArcsToNetworkGraphData(dataframe: TableType) {
  const tableRows = tableTypeToRowArray(dataframe);

  // The largest of the weights the arcs have, so that one missing doesn't lose them all
  const largestSize =
    tableRows?.reduce((acc, arc) => {
      return Math.max(acc, arcWeight(arc.weight) ?? 0);
    }, 0) || 0;

  return tableRows
    ?.filter((arc) => arc.start != null && arc.end != null)
    .map((arc) => {
      const weight = arcWeight(arc.weight);
      return {
        from: arc.start,
        to: arc.end,
        // An arc with no weight has no width, which the chart draws at its default, and arcs
        // whose weights are all 0 are as wide as the lightest
        width:
          weight === undefined
            ? NaN
            : ((largestSize > 0 ? weight / largestSize : 0) + 1) * 2,
        color: arc.color,
        custom: {
          length: arc.length,
          directed: arc.directed,
        },
      };
    });
}

/**
 * The table's rows, each its cells by their columns' names, its index's too. A row is a node when
 * it has an id, or an arc when it has its ends, whatever its other cells hold, so none is skipped:
 * a node of size 0 indexed by its id is still a node
 */
function tableTypeToRowArray(dataframe: TableType) {
  return dataframe[0]?.values.map((_, i) => {
    const row: Record<string, ScalarTypeValues> = {};
    for (const col of dataframe) {
      row[col.name] = col.values[i] as ScalarTypeValues;
    }
    return row;
  });
}

export function tableTypeToTreeMapDataAndLevels(
  dataframe: TableType,
  theme: MantineTheme,
  valueColumnMap: {
    valueColName: string;
    colorValueColName: string;
  },
  label: CellLabel = plainLabel
): {
  data: NestedData[];
  levels: Record<string, unknown>[];
} {
  const indexCols = dataframe.filter((col) => col.isIndex);
  const dataCols = dataframe.filter((col) => !col.isIndex);

  const [col1, col2, col3] = indexCols;

  const valueCol = dataCols.find(
    (col) => col.name === valueColumnMap.valueColName
  );
  const colorValueCol = dataCols.find(
    (col) => col.name === valueColumnMap.colorValueColName
  );

  assertFits('treemap', dataframe, valueColumnMap.valueColName);
  if (!valueCol || !col1) return { data: [], levels: [] };

  const out: {
    id: string;
    parent: string;
    name: string;
    value?: number;
    custom?: {
      valueColName: string;
      colorValueColName?: string;
      colorValue?: number;
    };
  }[] = [];

  // A missing element, or an empty text, has no node
  const keyAt = (col: AnyColumnType | undefined, i: number) =>
    col?.values[i] == null ? '' : keyOf(col.values[i]);

  const seen1 = new Set<string>();
  col1.values.forEach((v1, i) => {
    const key1 = keyAt(col1, i);
    if (key1 && !seen1.has(key1)) {
      seen1.add(key1);
      out.push({ id: key1, parent: '', name: label(col1, v1) });
    }
  });

  // — Level 2: children of level 1 —
  const seen2 = new Set<string>();
  for (let i = 0; i < col1.values.length; i++) {
    const key1 = keyAt(col1, i);
    const key2 = keyAt(col2, i);
    if (!key1 || !key2) continue;

    const id2 = `${key1}|${key2}`;
    if (!seen2.has(id2)) {
      seen2.add(id2);
      out.push({ id: id2, parent: key1, name: label(col2, col2?.values[i]) });
    }
  }

  // — Level 3: leaves —
  for (let i = 0; i < valueCol.values.length; i++) {
    const key1 = keyAt(col1, i);
    const key2 = keyAt(col2, i);
    const key3 = keyAt(col3, i);
    const raw = valueCol.values[i] as number | undefined;
    if (!key1 || !key2 || !key3 || raw == null || isNaN(raw)) continue;

    const parent = `${key1}|${key2}`;
    const id = `${parent}|${key3}`;

    out.push({
      id,
      parent,
      name: label(col3, col3?.values[i]),
      value: raw,
      custom: {
        valueColName: valueCol.name,
        colorValueColName: colorValueCol?.name,
        colorValue: colorValueCol?.values[i] as number | undefined,
      },
    });
  }

  const levels = indexCols.slice(0, -1).map((_, i) => ({
    level: i + 1,
    layoutAlgorithm: i === 0 ? 'sliceAndDice' : 'stripes',
    dataLabels: {
      enabled: true,
      align: 'left',
      verticalAlign: i === 0 ? 'top' : 'bottom',
      style: {
        fontSize: i === 0 ? theme.fontSizes.xl : theme.fontSizes.sm,
      },
    },
  }));

  return { data: out, levels };
}
