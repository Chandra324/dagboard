import type {
  Array_MaskJson,
  ArrayJson,
  DimensionJson,
  DoubleArrayJson,
  FloatArrayJson,
} from '@microquant/contracts/shared/wire_types';

import type {
  AnyColumnType,
  ColumnType,
  ScalarType,
  ScalarTypeValues,
  TableType,
} from '../../../dashboards/types/LatestWidgetConfig.ts';
import { numberToTimestamp, timestampToNumber } from '../date-utils.ts';

/**
 * A float array's items, as the decoder keeps them: protobuf JSON writes NaN and the infinities as the strings
 * 'NaN', 'Infinity' and '-Infinity', which float columns hold as they come.
 */
export const floatItems = (floats: FloatArrayJson | DoubleArrayJson) =>
  floats.items as number[] | undefined;

/**
 * An array's floats, from `doubles` or `floats`: both hold FLOAT, `doubles` with every digit of a 64-bit float and
 * `floats` rounded to 32 bits.
 */
export const floatsOf = (array: ArrayJson | undefined) =>
  array?.doubles ?? array?.floats;

/**
 * An array's items with null for each element its null mask marks. A masked slot holds a placeholder, and MISSING
 * reads as NULL (wire_types.proto).
 */
export function unmask<T>(array: ArrayJson, items: T[]): (T | null)[] {
  const masked = Object.keys(array.masked ?? {});
  if (masked.length === 0) {
    return items;
  }
  const out: (T | null)[] = [...items];
  for (const key of masked) {
    const i = Number(key);
    if (Number.isInteger(i) && i >= 0 && i < out.length) {
      out[i] = null;
    }
  }
  return out;
}

/**
 * An array's items and null mask, from values that may hold null: a null or undefined element keeps its slot, which
 * holds `placeholder`, so positions line up for readers that ignore the mask (wire_types.proto).
 */
export function maskNulls<T, U>(
  values: readonly (T | null | undefined)[],
  item: (value: T) => U,
  placeholder: U
): { items: U[]; masked: { [key: string]: Array_MaskJson } } {
  const masked: { [key: string]: Array_MaskJson } = {};
  const items = values.map((value, i) => {
    if (value === null || value === undefined) {
      masked[i] = 'NULL';
      return placeholder;
    }
    return item(value);
  });
  return { items, masked };
}

// A masked slot's placeholders: protojson writes a float's NaN as 'NaN', and an empty Timestamp as the epoch
export const NAN = 'NaN' as unknown as number;
export const EPOCH = numberToTimestamp(0);

/**
 * A float as protobuf JSON holds it: NaN, Infinity and -Infinity as the strings 'NaN', 'Infinity' and '-Infinity',
 * which protobuf-es refuses as numbers. A float read from the wire may already be one of those strings.
 */
export function toWireFloat(value: unknown): number {
  const n = Number(value);
  if (Number.isNaN(n)) {
    return NAN;
  }
  if (n === Infinity) {
    return 'Infinity' as unknown as number;
  }
  if (n === -Infinity) {
    return '-Infinity' as unknown as number;
  }
  return n;
}

/**
 * A table's index as the wire's dimensions, with the table's rows in the order the dimensions give them
 * (wire_types.proto). One index level is sent with every label, repeats included, as the Python bridge sends it.
 * Several levels are sent as the product of each level's unique values, the first level outermost, so the
 * rows must hold each combination once: they're put in the product's order, and anything else is refused with a
 * message that says why.
 */
export function toIndex(table: TableType): {
  dimensions: DimensionJson[];
  table: TableType;
} {
  const levels = table.filter((col) => col.isIndex);
  if (levels.length <= 1) {
    return {
      dimensions: levels.map((col) =>
        toDimension(col, col.values, col.values.length)
      ),
      table,
    };
  }

  const rows = levels[0]!.values.length;
  if (table.some((col) => col.values.length !== rows)) {
    throw new Error(
      `The table's columns have different lengths: ${table
        .map((col) => `${col.name} has ${col.values.length}`)
        .join(', ')}.`
    );
  }
  // each level's unique values, compared by value so dates match, in the order they first appear
  const uniques = levels.map((col) => {
    const positions = new Map<string, number>();
    const values: (ScalarTypeValues | null)[] = [];
    for (const value of col.values) {
      const key = valueKey(value);
      if (!positions.has(key)) {
        positions.set(key, values.length);
        values.push(value);
      }
    }
    return { positions, values };
  });
  const combinations = uniques.reduce((n, u) => n * u.values.length, 1);
  if (combinations !== rows) {
    throw new Error(
      `The index must hold every combination of its levels' values once: it has ${rows} rows, and its levels' ` +
        `values make ${combinations} combinations (${levels
          .map((col, i) => `${uniques[i]!.values.length} ${col.name}`)
          .join(' × ')}).`
    );
  }
  // order[p] is the row at position p of the product
  const order: number[] = new Array<number>(rows);
  for (let row = 0; row < rows; row++) {
    let position = 0;
    levels.forEach((col, i) => {
      const u = uniques[i]!;
      position =
        position * u.values.length +
        u.positions.get(valueKey(col.values[row]))!;
    });
    if (order[position] !== undefined) {
      throw new Error(
        `The index repeats the row (${levels
          .map((col) => formatValue(col.values[row]))
          .join(', ')}).`
      );
    }
    order[position] = row;
  }

  return {
    dimensions: levels.map((col, i) =>
      toDimension(col, uniques[i]!.values, uniques[i]!.values.length)
    ),
    table: table.map(
      (col) =>
        ({
          ...col,
          values: order.map((row) => col.values[row]),
        }) as AnyColumnType
    ),
  };
}

function valueKey(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (value instanceof Date) {
    return `date:${value.getTime()}`;
  }
  return `${typeof value}:${String(value)}`;
}

function formatValue(value: unknown): string {
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  return String(value);
}

function toDimension<T extends ScalarType>(
  col: ColumnType<T>,
  items: (ScalarTypeValues | null)[],
  size: number
): DimensionJson {
  switch (col.type) {
    case 'str': {
      const { items: strings, masked } = maskNulls(
        items as string[],
        (it) => it,
        ''
      );
      return {
        name: col.name,
        size,
        values: { strings: { items: strings }, masked },
      };
    }
    case 'int': {
      const { items: ints, masked } = maskNulls(items, (it) => `${it}`, '0');
      return {
        name: col.name,
        size,
        values: { ints: { items: ints }, masked },
      };
    }
    case 'float': {
      const { items: floats, masked } = maskNulls(items, toWireFloat, NAN);
      return {
        name: col.name,
        size,
        values: { floats: { items: floats }, masked },
      };
    }
    case 'bool': {
      const { items: bools, masked } = maskNulls(items, (it) => !!it, false);
      return {
        name: col.name,
        size,
        values: { bools: { items: bools }, masked },
      };
    }
    case 'date':
    case 'datetime': {
      const { items: timestamps, masked } = maskNulls(
        items as Date[],
        (it) => numberToTimestamp(it.getTime()),
        EPOCH
      );
      return {
        name: col.name,
        size,
        values: { timestamps: { items: timestamps }, masked },
      };
    }
  }
  throw new Error(`Unsupported data type: ${JSON.stringify(col)}`);
}

export function fromDimensions(
  dimensions: DimensionJson[],
  areIndexes = false,
  start = 0
): TableType {
  if (dimensions.length <= start) {
    return [];
  }
  const table: TableType = [];
  const subTable = fromDimensions(dimensions, areIndexes, start + 1)!; // [{name: HELLO, values: 1,2,3,4,5,6}]
  const dimension = dimensions[start]!;
  let column: AnyColumnType;

  const values = dimension.values;
  if (values == undefined) {
    // A level sent with its size alone, such as a RangeIndex: its labels are 0, 1, …
    column = {
      name: dimension.name ?? '',
      type: 'int',
      values: rangeLabels(dimension.size ?? 0),
      isIndex: areIndexes,
    };
  } else if (values.strings != undefined) {
    column = {
      name: dimension.name!,
      type: 'str',
      values: unmask(values, values.strings.items!),
      isIndex: areIndexes,
    };
  } else if (values?.timestamps != undefined) {
    column = {
      name: dimension.name!,
      type: 'date',
      values: unmask(
        values,
        values.timestamps.items!.map((ts) => new Date(timestampToNumber(ts)))
      ),
      isIndex: areIndexes,
    };
  } else if (values?.ints != undefined) {
    column = {
      name: dimension.name!,
      type: 'int',
      values: unmask(
        values,
        values.ints.items!.map((it) => parseInt(it))
      ),
      isIndex: areIndexes,
    };
  } else if (floatsOf(values) != undefined) {
    column = {
      name: dimension.name!,
      type: 'float',
      values: unmask(values!, floatItems(floatsOf(values)!)!),
      isIndex: areIndexes,
    };
  } else if (values.bools != undefined) {
    column = {
      name: dimension.name!,
      type: 'bool',
      values: unmask(values, values.bools.items ?? []),
      isIndex: areIndexes,
    };
  } else {
    throw new Error(`Unsupported dimension type: ${JSON.stringify(dimension)}`);
  }

  if (subTable.length == 0) {
    return [column];
  } else {
    const values = column.values.flatMap((val) =>
      subTable[0]!.values.map((_) => val)
    );
    table.push({
      name: column.name,
      type: column.type,
      isIndex: column.isIndex,
      values: values,
    } as AnyColumnType);

    subTable.forEach((subCol) => {
      const values = column.values.flatMap(() => subCol.values as unknown);
      table.push({
        name: subCol.name,
        type: subCol.type,
        isIndex: column.isIndex,
        values: values,
      } as AnyColumnType);
    });
  }

  return table;
}

function rangeLabels(size: number): number[] {
  return Array.from({ length: size }, (_, i) => i);
}

/**
 * A dimension's labels as text, of any type the wire holds them in: a pivot's years, dates or
 * bools are labels too. A level sent with its size alone is labelled 0, 1, …, as pandas labels a
 * RangeIndex. The text doesn't depend on the locale, since a widget's settings keep a column by
 * its name: a time is written as pandas writes it, in UTC, and a day at midnight as the day alone.
 */
function dimensionLabels(dimension: DimensionJson): string[] {
  const values = dimension.values;
  const text = (items: unknown[], label: (item: never) => string) =>
    unmask(values!, items).map((item) => (item === null ? '' : label(item as never)));
  if (values == undefined) {
    return rangeLabels(dimension.size ?? 0).map(String);
  } else if (values.strings != undefined) {
    return text(values.strings.items ?? [], (it: string) => it);
  } else if (values.ints != undefined) {
    return text(values.ints.items ?? [], (it: string | number) => `${it}`);
  } else if (floatsOf(values) != undefined) {
    return text(floatItems(floatsOf(values)!) ?? [], (it: number) => `${it}`);
  } else if (values.bools != undefined) {
    return text(values.bools.items ?? [], (it: boolean) => (it ? 'True' : 'False'));
  } else if (values.timestamps != undefined) {
    return text(values.timestamps.items ?? [], (it: string) => timeLabel(timestampToNumber(it)));
  }
  throw new Error(`Unsupported dimension type: ${JSON.stringify(dimension)}`);
}

function timeLabel(time: number): string {
  const day = new Date(time).toISOString().slice(0, 10);
  if (time % 86_400_000 === 0) {
    return day;
  }
  return `${day} ${new Date(time).toISOString().slice(11, 19)}`;
}

/**
 * The names of a dataframe's `count` columns, from its column dimensions: one level's labels, 0, 1,
 * … for columns sent by their size alone, or, for several levels, each column's label of every
 * level joined with spaces, such as `a sum`. The columns of several levels are their labels'
 * product, the first level outermost (wire_types.proto), as the rows of several levels are.
 */
export function columnNames(
  dimensions: DimensionJson[] | undefined,
  count: number
): string[] {
  if (dimensions === undefined || dimensions.length === 0) {
    return rangeLabels(count).map(String);
  }
  if (count === 1 && dimensions.length === 1 && dimensions[0]!.values == null) {
    // One column with no label, such as pd.DataFrame([1, 2, 3])'s or an unnamed series'
    // to_frame(), stays unnamed, as a series' values are, which the time series widgets look for
    return [''];
  }
  const levels = dimensions.map(dimensionLabels);
  return rangeLabels(count).map((column) => {
    const parts: string[] = [];
    let rest = column;
    for (let level = levels.length - 1; level >= 0; level--) {
      const labels = levels[level]!;
      if (levels.length === 1) {
        parts.unshift(labels[rest] ?? '');
      } else {
        parts.unshift(labels.length === 0 ? '' : labels[rest % labels.length]!);
        rest = labels.length === 0 ? rest : Math.floor(rest / labels.length);
      }
    }
    return parts.join(' ');
  });
}
