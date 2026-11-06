import type { DataTypeJson } from '@microquant/contracts/shared/type_system';
import type {
  ArrayJson,
  SeriesJson,
  ValueJson,
} from '@microquant/contracts/shared/wire_types';

import type {
  ColumnType,
  ScalarType,
  TableType,
} from '../../../../dashboards/types/LatestWidgetConfig.ts';
import {
  floatItems,
  floatsOf,
  fromDimensions,
  toIndex,
  unmask,
} from '../dimensions-converter.ts';
import {
  fromWireFile,
  timestampDates,
  timestampsType,
  toWireArrayJson,
} from './columns.ts';
import type { SetVariable, VariableValue } from './variables.ts';

/**
 * A series as the wire's: its index columns as the index's dimensions, and its other column as
 * the values. Where it has several other columns, the last is sent. An empty series sends no
 * values, of its type.
 */
export function toWireSeries(value: SetVariable<'series'>): ValueJson {
  const { table, dimensions } = toIndex(value.value);
  let values: ArrayJson | undefined;

  if (table.length === 0) {
    values = toWireArrayJson({ type: value.type, values: [] });
  } else {
    table.forEach((col) => {
      if (!col.isIndex) {
        values = toWireArrayJson(col);
      }
    });
  }

  return {
    series: {
      values: { masked: {}, ...values },
      sparse: [],
      index: { dimensions },
    },
  };
}

/** Whether a wire series has an index: one with none is a list. */
export function hasIndex(series: SeriesJson): boolean {
  return !(
    series.index == undefined ||
    series.index.dimensions == undefined ||
    series.index.dimensions.length == 0
  );
}

// A series' column of values, which has no name
type ValuesColumn = {
  [T in ScalarType]: Omit<ColumnType<T>, 'name'>;
}[ScalarType];

/** A series of the column's type: the index columns of `table`, then the column, unnamed. */
function seriesOf(table: TableType, column: ValuesColumn): VariableValue {
  return {
    container: 'series',
    type: column.type,
    value: [...table, { name: '', ...column }],
  };
}

/**
 * A wire series with an index, as a table of its index columns and an unnamed column of its
 * values. Values of no type it reads give undefined.
 */
export function fromWireSeries(
  series: SeriesJson,
  dataType: DataTypeJson
): VariableValue | undefined {
  const dimensions = series.index?.dimensions || [];
  const table: TableType = [];
  // a series with 1 index column where the values are null is a series without an index column
  // so we only add the index column(s) if this is not the case
  if (!(dimensions.length == 1 && dimensions[0]!.values == null)) {
    table.push(...fromDimensions(dimensions, true));
  }
  const values = series.values;
  if (values?.strings != undefined) {
    return seriesOf(table, {
      type: 'str',
      values: unmask(values, values.strings.items || []),
    });
  } else if (floatsOf(values) != undefined) {
    return seriesOf(table, {
      type: 'float',
      values: unmask(values!, floatItems(floatsOf(values)!) || []),
    });
  } else if (values?.ints != undefined) {
    return seriesOf(table, {
      type: 'int',
      values: unmask(values, values.ints.items?.map((i) => parseInt(i)) || []),
    });
  } else if (values?.bools != undefined) {
    return seriesOf(table, {
      type: 'bool',
      values: unmask(values, values.bools.items ?? []),
    });
  } else if (values?.timestamps != undefined) {
    return seriesOf(table, {
      type: timestampsType(dataType),
      values: unmask(values, timestampDates(values.timestamps.items)),
    });
  } else if (values?.bytes != undefined) {
    return seriesOf(table, {
      type: 'bytes',
      values: unmask(values, (values.bytes.items ?? []).map(fromWireFile)),
    });
  }
  const valuesProps = Object.keys(series.values || {});
  if (
    valuesProps.length === 0 ||
    (valuesProps.length === 1 && valuesProps[0] === 'masked')
  ) {
    // this is a series without values, so we default to floats of nothing.
    return seriesOf(table, { type: 'float', values: [] });
  }
  return undefined;
}
