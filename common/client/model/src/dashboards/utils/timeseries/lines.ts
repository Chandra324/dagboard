import { t } from '../../../core/i18n/locale.ts';
import type { TableType } from '../../types/LatestWidgetConfig.ts';
import { RenderingError } from '../../types/RenderingError.ts';
import { DEFAULT_ID_REGEX, DEFAULT_LEGEND_FORMAT, legendName } from './legend.ts';
import { settingRegExp } from './settings.ts';
import {
  inTimeOrder,
  isMissingNumber,
  notATimeseries,
  timeseriesColumns,
  type TimeseriesColumns,
} from './table.ts';
import { getTrendLine } from './trend-line.ts';

/**
 * A timeseries' values by id, then by timestamp in milliseconds, without the NaN and missing
 * values and the rows with no id or timestamp. A timestamp that isn't a date is an error.
 */
function valueByTimestampById({
  timestamps,
  ids,
  values,
}: TimeseriesColumns): Record<string, Record<number, number>> {
  const byId: Record<string, Record<number, number>> = {};
  values.forEach((value, row) => {
    const id = ids[row] as string | null;
    const timestamp = timestamps[row];
    if (isMissingNumber(value) || id == null || timestamp == null) {
      return;
    }
    if (!(timestamp instanceof Date)) {
      throw new RenderingError(t('Invalid timestamp: expected a date and time'));
    }
    const time = timestamp.getTime();
    byId[id] = byId[id] || {};
    byId[id][time] = value as number;
  });
  return byId;
}

/**
 * A Line, Scatter or Bar Chart's series: a series of points in time order for each id, named by
 * `legendFormat` filled from the id's match of `idRegex`, and with `withTrendLine`, its trend
 * line before it. An empty table has none.
 */
export function seriesToTimeseriesChartData(
  series: TableType,
  legendFormat = DEFAULT_LEGEND_FORMAT,
  withTrendLine = false,
  idRegex = DEFAULT_ID_REGEX
): {
  name: string;
  originalName: string;
  data: number[][];
  withTrendLine?: boolean;
}[] {
  if (series.length === 0 || (series.length == 1 && series[0]?.values.length === 0)) {
    return [];
  }
  const columns = timeseriesColumns(series);
  if (columns === undefined) {
    throw notATimeseries();
  }
  const byId = valueByTimestampById(columns);
  const idRegExp = settingRegExp(idRegex, 'Id Regex');
  const data: { name: string; originalName: string; data: number[][]; type?: string }[] = [];
  Object.entries(byId).forEach(([id, valueByTimestamp]) => {
    const points = inTimeOrder(valueByTimestamp);
    // "{symbol}{(field)}" gives "AAPL(close)" for AAPL.close
    const name = legendName(id, legendFormat, idRegExp);
    if (withTrendLine) {
      data.push({ type: 'line', name, originalName: id, data: getTrendLine(points) });
    }
    data.push({ name, data: points, originalName: id });
  });
  return data;
}
