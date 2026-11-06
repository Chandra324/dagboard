import type { DataTypeJson } from '@microquant/contracts/shared/type_system';
import type {
  MultiMapJson,
  NamedTimestampArray_NamedTimestampJson,
  ValueJson,
} from '@microquant/contracts/shared/wire_types';

import type {
  Any,
  MultiMap,
  ScalarMap,
} from '../../../../dashboards/types/LatestWidgetConfig.ts';
import { numberToTimestamp, timestampToNumber } from '../../date-utils.ts';
import { generateDefault } from '../../default-data-util.ts';
import { NAN, toWireFloat } from '../dimensions-converter.ts';
import type { SetVariable, VariableValue } from './variables.ts';

// Both a scalar map, whose names are unique, and a multimap, whose names may repeat, travel as the
// wire's MultiMap: a list of (name, value) pairs in the field of the values' type.

/**
 * A map's date. A map has no null mask, so a missing date, such as a new row's, is sent with no value, which the wire
 * reads as an unset Timestamp and the client reads back as null.
 */
function namedTimestamp(
  name: string,
  value: unknown
): NamedTimestampArray_NamedTimestampJson {
  return value
    ? { name, value: numberToTimestamp((value as Date).getTime()) }
    : { name };
}

/** A scalar map as the wire's MultiMap. A missing value is sent as its type's default. */
export function toWireScalarMap(value: SetVariable<'scalarmap'>): ValueJson {
  const scalarmap = value.value;

  switch (value.type) {
    case 'str':
      return {
        multimap: {
          strings: {
            items: scalarmap.map(([key, value]) => ({
              name: key,
              value: value?.toString() || `${generateDefault('str', 'scalar')}`,
            })),
          },
        },
      };
    case 'int':
      return {
        multimap: {
          ints: {
            items: scalarmap.map(([key, value]) => ({
              name: key,
              value: value?.toString() || `${generateDefault('int', 'scalar')}`,
            })),
          },
        },
      };
    case 'float':
      return {
        multimap: {
          floats: {
            // A missing float is NaN, and 0 stays 0
            items: scalarmap.map(([key, value]) => ({
              name: key,
              value: value == null ? NAN : toWireFloat(value),
            })),
          },
        },
      };
    case 'bool':
      return {
        multimap: {
          bools: {
            items: scalarmap.map(([key, value]) => ({
              name: key,
              value: (value || generateDefault('bool', 'scalar')) as boolean,
            })),
          },
        },
      };
    case 'datetime':
      return {
        multimap: {
          timestamps: {
            items: scalarmap.map(([key, value]) => namedTimestamp(key, value)),
          },
        },
      };
    case 'bytes':
      return {
        multimap: {
          bytes: {
            items: scalarmap.map(([key, value]) => ({
              name: key,
              value: (value || generateDefault('bytes', 'scalar')) as Any,
            })),
          },
        },
      };
    default:
      throw new Error(`Unsupported value type: ${value.container} ${value.type}`);
  }
}

/** Each entry of a multimap as a wire item. */
function namedItems<T>(
  multimap: MultiMap,
  item: (name: string, value: MultiMap[number][1]) => T
): T[] {
  const items: T[] = [];
  multimap.forEach(([name, value]) => {
    items.push(item(name, value));
  });
  return items;
}

/** A multimap as the wire's MultiMap. A missing value is sent as its type's default. */
export function toWireMultiMap(value: SetVariable<'multimap'>): ValueJson {
  const multimap = value.value;

  switch (value.type) {
    case 'str':
      return {
        multimap: {
          strings: {
            items: namedItems(multimap, (name, value) => ({
              name,
              value: value?.toString() || `${generateDefault('str', 'scalar')}`,
            })),
          },
        },
      };
    case 'int':
      return {
        multimap: {
          ints: {
            items: namedItems(multimap, (name, value) => ({
              name,
              value: value?.toString() ?? `${generateDefault('int', 'scalar')}`,
            })),
          },
        },
      };
    case 'float':
      return {
        multimap: {
          floats: {
            items: namedItems(multimap, (name, value) => ({
              name,
              value: value == null ? NAN : toWireFloat(value),
            })),
          },
        },
      };
    case 'bool':
      return {
        multimap: {
          bools: {
            items: namedItems(multimap, (name, value) => ({
              name,
              value: (value ?? generateDefault('bool', 'scalar')) as boolean,
            })),
          },
        },
      };
    case 'datetime':
      return {
        multimap: {
          timestamps: { items: namedItems(multimap, namedTimestamp) },
        },
      };
    case 'bytes':
      return {
        multimap: {
          bytes: {
            items: namedItems(multimap, (name, value) => ({
              name,
              value: (value || generateDefault('bytes', 'scalar')) as Any,
            })),
          },
        },
      };
    default:
      throw new Error(
        `Unsupported value type for multimap conversion ${value.type}`
      );
  }
}

// How to read a multimap: by the container its output declares, or, where it declares none, as
// for a list of (name, value) pairs or an output with no spec, by its names: a multimap when one
// repeats, else a map
const multimapContainer = (
  multimap: MultiMapJson,
  dataType: DataTypeJson | undefined
): string => {
  const declared = dataType?.multimap?.container;
  if (declared != undefined) {
    return declared;
  }
  const items: { name?: string }[] =
    multimap.strings?.items ??
    multimap.floats?.items ??
    multimap.ints?.items ??
    multimap.bools?.items ??
    multimap.timestamps?.items ??
    multimap.bytes?.items ??
    [];
  const names = items.map(({ name }) => name ?? '');
  return new Set(names).size < names.length ? 'MULTIMAP' : 'MAP';
};

/**
 * A wire MultiMap as a scalar map, whose names are unique. A missing value reads as its type's
 * default, and a missing date as null.
 */
function fromWireScalarMap(multimap: MultiMapJson): VariableValue {
  if (multimap.strings) {
    return {
      type: 'str',
      container: 'scalarmap',
      value: (multimap.strings.items ?? []).map(({ name, value }) => [
        name!,
        value || generateDefault('str', 'scalar'),
      ]) as ScalarMap,
    };
  } else if (multimap.floats) {
    return {
      type: 'float',
      container: 'scalarmap',
      value: (multimap.floats.items ?? []).map(({ name, value }) => [
        name!,
        value ?? generateDefault('float', 'scalar'),
      ]) as ScalarMap,
    };
  } else if (multimap.ints) {
    return {
      type: 'int',
      container: 'scalarmap',
      value: (multimap.ints.items ?? []).map(({ name, value }) => [
        name!,
        value || generateDefault('int', 'scalar'),
      ]) as ScalarMap,
    };
  } else if (multimap.bools) {
    return {
      type: 'bool',
      container: 'scalarmap',
      value: (multimap.bools.items ?? []).map(({ name, value }) => [
        name!,
        value || generateDefault('bool', 'scalar'),
      ]) as ScalarMap,
    };
  } else if (multimap.timestamps) {
    // Read as datetimes, whichever type of time the output declares
    return {
      type: 'datetime',
      container: 'scalarmap',
      value: (multimap.timestamps.items ?? []).map(({ name, value }) => [
        name!,
        value ? new Date(timestampToNumber(value)) : null,
      ]) as ScalarMap,
    };
  } else if (multimap.bytes) {
    return {
      type: 'bytes',
      container: 'scalarmap',
      value: (multimap.bytes.items ?? []).map(({ name, value }) => [
        name!,
        value || generateDefault('bytes', 'scalar'),
      ]) as ScalarMap,
    };
  }
  // An empty map, which carries no values to give it a type
  return { type: 'str', container: 'scalarmap', value: [] };
}

/**
 * A wire MultiMap as a multimap, whose names may repeat. A missing value reads as its type's
 * default, and a missing date as null.
 */
function fromWireMultiMap(item: MultiMapJson): VariableValue {
  const multimap: MultiMap = [];

  if (item.strings) {
    item.strings.items?.forEach(({ name, value }) => {
      multimap.push([name!, value ?? generateDefault('str', 'scalar')]);
    });
    return { type: 'str', container: 'multimap', value: multimap };
  } else if (item.floats) {
    item.floats.items?.forEach(({ name, value }) => {
      multimap.push([name!, value ?? generateDefault('float', 'scalar')]);
    });
    return { type: 'float', container: 'multimap', value: multimap };
  } else if (item.ints) {
    item.ints.items?.forEach(({ name, value }) => {
      multimap.push([name!, value ?? generateDefault('int', 'scalar')]);
    });
    return { type: 'int', container: 'multimap', value: multimap };
  } else if (item.bools) {
    item.bools.items?.forEach(({ name, value }) => {
      multimap.push([name!, value ?? generateDefault('bool', 'scalar')]);
    });
    return { type: 'bool', container: 'multimap', value: multimap };
  } else if (item.timestamps) {
    item.timestamps.items?.forEach(({ name, value }) => {
      multimap.push([name!, value ? new Date(timestampToNumber(value)) : null]);
    });
    return { type: 'datetime', container: 'multimap', value: multimap };
  } else if (item.bytes) {
    item.bytes.items?.forEach(({ name, value }) => {
      multimap.push([name!, (value ?? generateDefault('bytes', 'scalar')) as Any]);
    });
    return { type: 'bytes', container: 'multimap', value: multimap };
  }
  // An empty multimap, which carries no values to give it a type
  return { type: 'str', container: 'multimap', value: multimap };
}

/** A wire MultiMap as a scalar map or a multimap, by `multimapContainer`. */
export function fromWireMap(
  multimap: MultiMapJson,
  dataType: DataTypeJson
): VariableValue {
  switch (multimapContainer(multimap, dataType)) {
    case 'ORDEREDMAP':
    case 'MAP':
      return fromWireScalarMap(multimap);
    case 'ORDEREDMULTIMAP':
    case 'MULTIMAP':
      return fromWireMultiMap(multimap);
    default:
      throw new Error(
        `Unsupported multimap container type: ${dataType?.multimap?.container}`
      );
  }
}
