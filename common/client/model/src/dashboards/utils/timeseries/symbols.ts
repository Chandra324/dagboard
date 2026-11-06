import type { TableType } from '../../types/LatestWidgetConfig.ts';
import { symbolAndField, type TimeSeriesIdColMapping } from './settings.ts';
import { notATimeseries, timeseriesColumns, type TimeseriesColumns } from './table.ts';

/** A timeseries' values by symbol, then by timestamp in milliseconds, then by field. */
export type ValueByFieldByTimestampBySymbol = Record<
  string,
  Record<number, Record<string, number>>
>;

/**
 * Whether a chart shows a symbol: every symbol when there are no specific ones, or else one that a
 * specific symbol names, ignoring case, or picks by its index among the symbols seen so far.
 */
function isPicked(
  symbol: string,
  specificSymbols: string[] | undefined,
  seenSymbols: string[]
): boolean {
  if (!(specificSymbols && specificSymbols.length > 0)) {
    return true;
  }
  return (
    specificSymbols.findIndex((specific) => {
      const index = Number(specific);
      if (specific.length > 0 && !isNaN(index)) {
        return seenSymbols.length > index
          ? seenSymbols[index]!.toUpperCase() == symbol.toUpperCase()
          : false;
      }
      return specific.toUpperCase() == symbol.toUpperCase();
    }) > -1
  );
}

/**
 * A timeseries' values by symbol, timestamp and field, each id split into its symbol and field by
 * the mapping's `groupRegExp`. A row with no id or timestamp is left out.
 * @param specificSymbols the symbols to keep, by name or by index; all of them when there are none
 */
export function valueByFieldByTimestampBySymbol(
  { timestamps, ids, values }: TimeseriesColumns,
  idColMapping: TimeSeriesIdColMapping,
  specificSymbols?: string[]
): ValueByFieldByTimestampBySymbol {
  const seenSymbols: string[] = [];
  const bySymbol: ValueByFieldByTimestampBySymbol = {};
  values.forEach((value, row) => {
    const id = ids[row] as string | null;
    const timestamp = timestamps[row] as Date | null;
    if (id == null || timestamp == null) {
      return;
    }
    const { symbol, field } = symbolAndField(id, idColMapping.groupRegExp);
    const time = timestamp.getTime();
    if (seenSymbols.indexOf(symbol) == -1) {
      seenSymbols.push(symbol);
    }
    if (isPicked(symbol, specificSymbols, seenSymbols)) {
      bySymbol[symbol] = bySymbol[symbol] || {};
      bySymbol[symbol][time] = bySymbol[symbol][time] || {};
      bySymbol[symbol][time][field] = value as number;
    }
  });
  return bySymbol;
}

/**
 * A Stock or Fan Chart's data: the timeseries' values by symbol, timestamp and field, given to
 * `formatFunc`, which makes the chart's series of them.
 * @param specificSymbols the symbols the chart shows, by name or by index; all of them when there
 * are none
 */
export function seriesToTimeseriesWithSymbolMappedChartData(
  series: TableType,
  idColMapping: TimeSeriesIdColMapping,
  formatFunc: (
    valueByFieldByTimestampBySymbol: ValueByFieldByTimestampBySymbol,
    idColMapping: TimeSeriesIdColMapping
    // The charts' series differ, and each caller reads its own as it needs
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ) => Record<string, any>[],
  specificSymbols?: string[]
) {
  const columns = timeseriesColumns(series);
  if (columns === undefined) {
    throw notATimeseries();
  }
  return formatFunc(
    valueByFieldByTimestampBySymbol(columns, idColMapping, specificSymbols),
    idColMapping
  );
}
