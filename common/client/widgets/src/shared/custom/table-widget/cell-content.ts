import { cellTimeText } from '@microquant/model/core/utils/date-utils';
import type {
  AnyColumnType,
  ScalarTypeValues,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { numberText } from '@microquant/ui-kit/core/utils/typed-number.ts';

import { fileText, formatNumber } from '../../utils/col-utils.ts';

/** A column's format, by the column's name, or undefined when it has none */
export function columnFormatOf(
  columnFormats: [string, string][] | undefined,
  name: string
): string | undefined {
  return columnFormats?.find((formatEntry) => formatEntry[0] === name)?.[1];
}

/** Whether a column's format draws its cells' arrays as small charts */
export function isSparkFormat(
  format: string | undefined
): format is 'sparkline' | 'sparkbar' {
  return format === 'sparkline' || format === 'sparkbar';
}

/**
 * What a cell shows: a file as its type and size, a date in the column's format, a number in
 * its format when the column is a number's and has one, and otherwise the value itself, which
 * a sparkline's array is. A missing element is a blank cell, which numeral would print as 0.
 */
export function cellContent(
  col: AnyColumnType,
  value: ScalarTypeValues | null | undefined,
  format: string | undefined
): ScalarTypeValues {
  if (value === null || value === undefined) {
    return '';
  }
  if (col.type == 'bytes') {
    return fileText(value);
  }
  if (col.type == 'date' || col.type == 'datetime') {
    return cellTimeText(value as Date, format, col.type);
  }
  if (format === undefined || format === '') {
    return typeof value === 'number' ? numberText(value) : value;
  }
  if (col.type == 'float' || col.type == 'int') {
    return formatNumber(value, format);
  }
  return value;
}
