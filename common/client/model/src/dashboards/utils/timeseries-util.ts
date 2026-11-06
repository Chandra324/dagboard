// The helpers that turn a timeseries, a table indexed by `timestamp` and `id` with an unnamed
// column of values, into the series the charts draw. Each kind has its module in `timeseries/`:
// reading the table, the charts' settings and legend names, the values by symbol and field that
// the Stock and Fan Charts share, and each chart's series.

export { filterTimeseries } from './timeseries/filter.ts';
export { timeSeriesToLargeHeatmapData, type DayAndTime } from './timeseries/heatmap.ts';
export { DEFAULT_ID_REGEX, DEFAULT_LEGEND_FORMAT, legendName } from './timeseries/legend.ts';
export { seriesToTimeseriesChartData } from './timeseries/lines.ts';
export { seriesToErrorBars, seriesToRegressionData } from './timeseries/regression.ts';
export { valueByFieldByTimestampBySymbolToMultipleSeriesData } from './timeseries/fan.ts';
export {
  DEFAULT_TIMESERIES_ID_COL_REGEXP,
  type TimeSeriesIdColMapping,
} from './timeseries/settings.ts';
export {
  seriesToTimeseriesWithAdditionalData,
  stockChartAdditionalLines,
  valueByFieldByTimestampBySymbolToOHLCData,
} from './timeseries/stock.ts';
export { seriesToTimeseriesWithSymbolMappedChartData } from './timeseries/symbols.ts';
export { cleanSeriesData } from './timeseries/table.ts';
export { getTrendLine } from './timeseries/trend-line.ts';
