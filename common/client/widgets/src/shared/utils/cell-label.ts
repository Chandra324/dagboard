// The text of a table's cell in a chart, as the tables show the same cell: the Tree's
// node labels, and the names of the Pie Chart's slices and the Sunburst's and Tree Map's nodes.
import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { cellTimeText } from '@microquant/model/core/utils/date-utils';

import { formatChartNumber } from './chart-utils.ts';

/**
 * A cell's label: a date as its day, a datetime in the chosen time zone, a float as the charts
 * write numbers, without float noise, other values as text, and a missing one empty.
 */
export function cellLabel(col: AnyColumnType | undefined, value: unknown) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return col?.type === 'datetime'
      ? cellTimeText(value, undefined, 'datetime')
      : cellTimeText(value, undefined, 'date', 'MMM DD YYYY');
  }
  if (col?.type === 'float' && typeof value === 'number') {
    return formatChartNumber(value);
  }
  return `${value}`;
}
