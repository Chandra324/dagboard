// The Stock Chart's data, for its two drawings: Lightweight Charts' on screen
// (lightweight.tsx), and ECharts' candlestick for print (echarts.tsx). It reads the series as the
// Highcharts widget does (in @microquant/widgets-highcharts).
import { useMemo } from 'react';
import {
  seriesToTimeseriesWithSymbolMappedChartData,
  stockChartAdditionalLines,
  valueByFieldByTimestampBySymbolToOHLCData,
  type TimeSeriesIdColMapping,
} from '@microquant/model/dashboards/utils/timeseries-util';

import {
  stackedPanes,
  yAxesOf,
  type YAxisConfig,
} from '../../shared/utils/highcharts-config.ts';
import type { StockChartVizWidgetProps } from './config.ts';

/** What the Stock Chart draws. */
export interface StockData {
  /** Each symbol's candles: timestamp, open, high, low and close. */
  candles: { name: string; data: number[][] }[];
  /**
   * The additional lines: timestamp and value. With several symbols shown, each symbol has its own,
   * named by the symbol and the field.
   */
  lines: { name: string; data: number[][] }[];
  /** The Config's y axes. */
  axes: YAxisConfig[];
  /**
   * Where the additional lines go: with the candles, on a second scale of their own (a Config with
   * several y axes, as Highcharts draws them), or in a pane below (axes with heights, as the MACD
   * sample's are).
   */
  linesOn: 'candles' | 'scale' | 'pane';
}

/** The Stock Chart's data, from its series and settings. */
export function useStockData({
  inputs: { '': series },
  settings: {
    Config: configStr,
    'Specific Series': specificSeries,
    'Additional Lines': additionalLines,
    'ID Column Regexp': groupRegExp,
    'Open Field': open,
    'Close Field': close,
    'High Field': high,
    'Low Field': low,
  },
}: StockChartVizWidgetProps): StockData {
  const config = useMemo(() => {
    try {
      return JSON.parse(configStr!);
    } catch {
      console.error(`Invalid JSON for: Config`);
      return {};
    }
  }, [configStr]);
  return useMemo(() => {
    const idColMapping: TimeSeriesIdColMapping = {
      additionalLines: [...additionalLines],
      groupRegExp: groupRegExp!,
      open: open!,
      high: high!,
      low: low!,
      close: close!,
    };
    const axes = yAxesOf(config);
    const candles =
      series == undefined
        ? []
        : seriesToTimeseriesWithSymbolMappedChartData(
            series,
            idColMapping,
            valueByFieldByTimestampBySymbolToOHLCData,
            [...specificSeries]
          ).map(({ name, data }) => ({
            name: name as string,
            data: data as number[][],
          }));
    // The lines of the symbols the candles show
    const lines =
      series == undefined
        ? []
        : stockChartAdditionalLines(
            series,
            [...additionalLines],
            idColMapping,
            [...specificSeries]
          );
    return {
      candles,
      lines,
      axes,
      linesOn: stackedPanes(axes)
        ? 'pane'
        : axes.length > 1
          ? 'scale'
          : 'candles',
    };
  }, [
    series,
    config,
    specificSeries,
    additionalLines,
    groupRegExp,
    open,
    high,
    low,
    close,
  ]);
}
