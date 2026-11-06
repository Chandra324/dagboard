import type { TableType } from '../../types/LatestWidgetConfig.ts';
import { columnNamed } from './table.ts';

/**
 * A timeseries' rows whose timestamp `timeFilter` keeps, in milliseconds, and, with
 * `symbolFilter`, whose id it keeps too. A row with no timestamp, or no id when there's a
 * `symbolFilter`, is left out, and a table with no `timestamp` column gives no columns.
 */
export function filterTimeseries(
  series: TableType,
  timeFilter: (timestamp: number) => boolean,
  symbolFilter?: (symbol: string) => boolean
): TableType {
  const timestamps = columnNamed(series, 'timestamp');
  const ids = columnNamed(series, 'id');
  if (timestamps === undefined) {
    return [];
  }

  let rows: number[] = [];
  timestamps.values.forEach((timestamp, row) => {
    if (timestamp != null && timeFilter((timestamp as Date).getTime())) {
      rows.push(row);
    }
  });
  if (symbolFilter != undefined && ids !== undefined) {
    rows = rows.filter((row) => {
      const symbol = ids.values[row] as string | null;
      return symbol != null && symbolFilter(symbol);
    });
  }

  return series.map((column) => ({
    ...column,
    values: rows.map((row) => column.values[row]),
  })) as TableType;
}
