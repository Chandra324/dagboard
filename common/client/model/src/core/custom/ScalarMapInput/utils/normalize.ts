import type { ScalarMap } from '../../../../dashboards/types/LatestWidgetConfig.ts';

export function normalizeStringMap(
  columnFormats:
    | readonly string[]
    | string[]
    | string
    | Record<string, string>
    | ScalarMap
): ScalarMap {
  if (Array.isArray(columnFormats)) {
    if (columnFormats.length === 0) {
      return columnFormats as ScalarMap;
    }

    if (Array.isArray(columnFormats[0])) {
      // if the first element is an array, we assume it's already in ScalarMap format
      return columnFormats as ScalarMap;
    }

    // ! at one point column formats was an array of stringified key / value tuples
    // ! e.g. ["['colName', 'format']", "['colName2', 'format2']"]
    try {
      // if the first element is a string, we assume it's a JSON string
      const parsed = columnFormats.map((item) => {
        if (typeof item === 'string') {
          return JSON.parse(item);
        }
        return item;
      });

      return parsed;
    } catch {
      console.warn(
        'Failed to parse columnFormats as array of stringified key / value tuples, returning empty array'
      );
      return [];
    }
  }

  // ! at one point column formats was a stringified object "{}"
  else if (typeof columnFormats === 'string') {
    if (columnFormats.trim() === '') {
      return [];
    }

    try {
      const parsed = JSON.parse(columnFormats);

      return Object.entries(parsed);
    } catch {
      console.warn(
        'Failed to parse columnFormats as stringified object, returning empty array'
      );

      return [];
    }
  } else if (typeof columnFormats === 'object') {
    if (
      Object.entries(columnFormats).every(
        ([key]: [string, string]) => typeof key === 'string'
      )
    ) {
      return Object.entries(columnFormats);
    } else {
      console.warn(
        'columnFormats is an object but not a valid ScalarMap, returning empty array'
      );
      return [];
    }
  } else {
    console.warn(
      'columnFormats is not a valid type, expected string, array, or object, returning empty array'
    );
    return [];
  }
}
