import type { TableType } from '../../types/LatestWidgetConfig.ts';
import { settingRegExp, type TimeSeriesIdColMapping } from './settings.ts';
import {
  valueByFieldByTimestampBySymbol,
  type ValueByFieldByTimestampBySymbol,
} from './symbols.ts';
import { inTimeOrder, isMissingNumber, timeseriesColumns } from './table.ts';

/** A Stock Chart's series: a symbol's candles, or an additional line, with its points. */
type StockChartSeries = { name: string; data: number[][] };

/** A candle's four values, with the setting that names each one's field. */
const CANDLE_FIELDS = [
  ['open', 'Open Field'],
  ['high', 'High Field'],
  ['low', 'Low Field'],
  ['close', 'Close Field'],
] as const;

/**
 * The field a setting names, among a row's fields: the field of that very name, or else the
 * first field the setting matches as a regular expression.
 */
function fieldNamed(fields: string[], name: string, pattern: RegExp): string | undefined {
  return fields.includes(name) ? name : fields.find((field) => pattern.test(field));
}

/**
 * A Stock Chart's candles, for each symbol: [timestamp, open, high, low, close] in time order,
 * without the candles that miss a value or have NaN.
 */
export function valueByFieldByTimestampBySymbolToOHLCData(
  valueByFieldByTimestampBySymbol: ValueByFieldByTimestampBySymbol,
  idColMapping: TimeSeriesIdColMapping
): StockChartSeries[] {
  // Each value's field is the one its setting names, as a literal or a regular expression, among
  // the series' fields. An empty setting names the value's own field, such as "open".
  const settings = CANDLE_FIELDS.map(([value, setting]) => {
    const name = (idColMapping[value] as string | undefined) || value;
    return { name, pattern: settingRegExp(name, setting) };
  });

  return Object.entries(valueByFieldByTimestampBySymbol).map(
    ([symbol, valueByFieldByTimestamp]) => ({
      name: symbol,
      data: inTimeOrder(valueByFieldByTimestamp)
        .map(([timestamp, valueByField]) => {
          const fields = Object.keys(valueByField);
          const ohlc = settings.map(({ name, pattern }) => {
            const field = fieldNamed(fields, name, pattern);
            return field === undefined ? undefined : valueByField[field];
          });
          return [timestamp, ...ohlc] as number[];
        })
        .filter(([, ...ohlc]) => !ohlc.some(isMissingNumber)),
    })
  );
}

/**
 * An additional line's points for each symbol, in the order the rows first name them: its field's
 * values in time order, without the missing and NaN ones.
 * @param specificSymbols the symbols to keep, by name or by index, as the candles' Specific
 * Series picks them; all of them when there are none
 */
export function seriesToTimeseriesWithAdditionalData(
  series: TableType,
  additionalLine: string,
  idColMapping: TimeSeriesIdColMapping,
  specificSymbols?: string[]
): StockChartSeries[] {
  const columns = timeseriesColumns(series);
  if (columns === undefined) {
    return [];
  }
  const bySymbol = valueByFieldByTimestampBySymbol(columns, idColMapping, specificSymbols);
  return Object.entries(bySymbol).map(([symbol, valueByFieldByTimestamp]) => ({
    name: symbol,
    data: inTimeOrder(valueByFieldByTimestamp)
      .map(([timestamp, valueByField]) => [timestamp, valueByField[additionalLine]!])
      .filter(([, value]) => !isMissingNumber(value)),
  }));
}

/**
 * A Stock Chart's additional lines, for the symbols it shows: with one symbol, a line per
 * additional field, named by the field; with several, a line per symbol and field, named by both,
 * such as "MSFT sma", so the lines can be told apart.
 * @param specificSymbols the symbols the chart shows, by name or by index; all of them when there
 * are none
 */
export function stockChartAdditionalLines(
  series: TableType,
  additionalLines: string[],
  idColMapping: TimeSeriesIdColMapping,
  specificSymbols?: string[]
): StockChartSeries[] {
  return additionalLines.flatMap((additionalLine) => {
    const bySymbol = seriesToTimeseriesWithAdditionalData(
      series,
      additionalLine,
      idColMapping,
      specificSymbols
    );
    if (bySymbol.length <= 1) {
      return [{ name: additionalLine, data: bySymbol[0]?.data ?? [] }];
    }
    return bySymbol.map(({ name: symbol, data }) => ({
      name: `${symbol} ${additionalLine}`,
      data,
    }));
  });
}
