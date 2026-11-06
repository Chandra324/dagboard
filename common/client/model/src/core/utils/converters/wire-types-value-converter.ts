import type { DataTypeJson } from '@microquant/contracts/shared/type_system';
import type { ValueJson } from '@microquant/contracts/shared/wire_types';

import type { NamedVariable } from '../../../dashboards/types/LatestWidgetConfig.ts';
import { fromWireArray, toWireArray } from './wire-values/arrays.ts';
import { fromWireDataFrame, toWireDataFrame } from './wire-values/dataframes.ts';
import { fromWireMap, toWireMultiMap, toWireScalarMap } from './wire-values/maps.ts';
import { fromWireScalar, toWireScalar } from './wire-values/scalars.ts';
import { fromWireSeries, hasIndex, toWireSeries } from './wire-values/series.ts';
import { hasValue, type VariableValue } from './wire-values/variables.ts';

// The conversion of a variable's value to the wire's Value and back. Each family of values has its
// module in `wire-values/`: scalars, lists (a series with no index on the wire), series,
// dataframes, and scalar maps and multimaps (both a MultiMap on the wire).

/** A variable's value as the wire's Value, by its container. */
export function toWireTypesValue(value: NamedVariable): ValueJson {
  // None, in any container: a brick's input such as `params: dict | None = None` defaults to it,
  // and reads back from the wire as null
  if (!hasValue(value)) {
    return { none: {} };
  }
  const { container, type } = value;
  switch (value.container) {
    case 'scalar':
      return toWireScalar(value);
    case 'array':
      return toWireArray(value);
    case 'series':
      return toWireSeries(value);
    case 'dataframe':
      return toWireDataFrame(value);
    case 'scalarmap':
      return toWireScalarMap(value);
    case 'multimap':
      return toWireMultiMap(value);
  }
  throw new Error(`Unsupported value type: ${container} ${type}`);
}

// Whether a value holds nothing at all, as an empty map from an older worker is sent
const isEmptyValue = (item: ValueJson): boolean =>
  Object.keys(item).length === 0;

/**
 * A wire Value as a variable's value, by the field that holds it. `dataType`, the output's
 * declared type, says how to read what the wire leaves open: a multimap's container, and the
 * type of a list's or series' times, or of an empty list.
 */
export function fromWireTypesValue(
  item: ValueJson | undefined,
  dataType: DataTypeJson
): VariableValue {
  // A missing or empty value, as a worker sends for a result it has no value for, such as an
  // empty dict, reads as none
  if (item == undefined || item.none != undefined || isEmptyValue(item)) {
    return { container: 'scalar', type: 'unknown', value: null };
  } else if (item.scalar != undefined) {
    return fromWireScalar(item.scalar) ?? unconvertible(item);
  } else if (item.series != undefined) {
    const value = hasIndex(item.series)
      ? fromWireSeries(item.series, dataType)
      : fromWireArray(item.series.values, dataType);
    if (value !== undefined) {
      return value;
    }
    console.warn('Unknown series type', item);
    return { container: 'series', type: 'unknown', value: [] };
  } else if (item.multimap) {
    return fromWireMap(item.multimap, dataType);
  } else if (item.dataframe) {
    return fromWireDataFrame(item.dataframe);
  }
  return unconvertible(item);
}

function unconvertible(item: ValueJson): never {
  throw new Error(
    `Unable to convert result to VariableWithValue: ${JSON.stringify(item)}`
  );
}
