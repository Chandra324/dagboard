// The Line Chart on Apache ECharts, in the appearance's theme. It takes the
// same slots and settings as the Highcharts widget (in @microquant/widgets-highcharts), reads the
// Config's y axes and each series' type and style, and sends the same outputs: a drag across the
// plot selects a range, and a click a point.
import { useMemo } from 'react';
import {
  filterTimeseries,
  seriesToTimeseriesChartData,
} from '@microquant/model/dashboards/utils/timeseries-util';
import { describeTimeSeries } from '../../shared/utils/chart-description.ts';
import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  AriaComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { use, type ECharts, type EChartsCoreOption } from 'echarts/core';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';

import { useChartLook, type ChartLook } from '../../shared/chart-theme.ts';
import EChart from '../../shared/custom/EChart.tsx';
import {
  nearestPoint,
  rangeOfSelection,
  sameValues,
} from '../../shared/utils/chart-utils.ts';
import {
  baseOption,
  plotLines,
  timeAxis,
  valueAxis,
  zoomSelect,
} from '../../shared/utils/echarts-option.ts';
import {
  markersOf,
  seriesOf,
  yAxesOf,
  type SeriesConfig,
} from '../../shared/utils/highcharts-config.ts';
import type { LineChartVizWidgetProps } from './config.ts';

use([
  BarChart,
  LineChart,
  ScatterChart,
  AriaComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  ToolboxComponent,
  TooltipComponent,
  CanvasRenderer,
  SVGRenderer,
]);

/** A line of the chart: its legend's name, its id in the series, its points and its type. */
export interface LineData {
  name: string;
  originalName: string;
  data: number[][];
  /** Highcharts' type: `line`, `area`, or one the Config gives, such as `column`. */
  type: string;
  /** Its y axis, when the Config gives each line one. */
  yAxis?: number;
}

/**
 * The most points a line has for its markers to show, unless the Config says. Highcharts shows
 * them where the points are at least two markers apart, about this many across a dashboard's
 * chart.
 */
export const MARKER_POINTS = 60;

// A Highcharts marker's symbol, as ECharts draws it
const SYMBOLS: Record<string, { symbol: string; symbolRotate?: number }> = {
  circle: { symbol: 'circle' },
  square: { symbol: 'rect' },
  diamond: { symbol: 'diamond' },
  triangle: { symbol: 'triangle' },
  'triangle-down': { symbol: 'triangle', symbolRotate: 180 },
};

// A series' markers: their size, as Highcharts' radius of 4 by default, and symbol
const markerOf = ({ marker }: SeriesConfig) => ({
  symbolSize: (marker.radius ?? 4) * 2,
  ...(marker.symbol !== undefined && SYMBOLS[marker.symbol]),
});

/**
 * What a screen reader says of the chart, as Highcharts' accessibility module described it: its
 * lines, and the range of time their data covers. Each line's values follow, which Highcharts read
 * out point by point.
 */
export function describeLines(lines: readonly LineData[]): string {
  return describeTimeSeries('line', lines);
}

/**
 * The chart's option: the lines, on a time axis, with the Config's y axes, and each series' type,
 * color, dashes, width and markers. The `area` chart type draws its lines without a stroke, as
 * Highcharts does.
 */
export function lineChartOption(
  lines: readonly LineData[],
  config: unknown,
  look: ChartLook,
  chartType = 'line'
): EChartsCoreOption {
  const axes = yAxesOf(config);
  const yAxes = lines.some((line) => line.yAxis !== undefined)
    ? axes
    : axes.slice(0, 1);
  const styles = seriesOf(config);
  const markers = markersOf(config);
  return {
    ...baseOption(),
    aria: { enabled: true, label: { description: describeLines(lines) } },
    // Below the plot, the time axis's labels: the legend is the widget's (EChart.tsx)
    grid: { left: 8, right: 8, top: 32, bottom: 8 },
    toolbox: zoomSelect(),
    tooltip: { trigger: 'axis' },
    xAxis: timeAxis(),
    yAxis: (yAxes.length ? yAxes : [undefined]).map((axis) => valueAxis(axis)),
    series: lines.map((line, index) => {
      const yAxisIndex = line.yAxis ?? 0;
      // As Highcharts merges them, a Config's series styles the line in its place
      const style = styles[index] ?? { marker: {} };
      // An axis's plot lines go with the first line on it
      const first =
        lines.findIndex((other) => (other.yAxis ?? 0) == yAxisIndex) == index;
      const series = {
        name: line.name,
        data: line.data,
        yAxisIndex,
        itemStyle:
          style.color === undefined ? undefined : { color: style.color },
        markLine: first ? plotLines(look, yAxes[yAxisIndex]) : undefined,
      };
      if (line.type == 'column' || line.type == 'bar')
        return { ...series, type: 'bar' };
      if (line.type == 'scatter')
        return { ...series, type: 'scatter', ...markerOf(style) };
      const area = line.type == 'area' || line.type == 'areaspline';
      return {
        ...series,
        type: 'line',
        smooth: line.type == 'spline' || line.type == 'areaspline',
        showSymbol:
          style.marker.enabled ?? markers ?? line.data.length <= MARKER_POINTS,
        ...markerOf(style),
        sampling: 'lttb',
        lineStyle: {
          width: style.lineWidth ?? (chartType == 'area' ? 0 : 2),
          type: style.dash ?? 'solid',
        },
        areaStyle: area ? { origin: 'start', opacity: 0.75 } : undefined,
      };
    }),
  };
}

export default function LineChartWidget({
  inputs: { '': series },
  settings: {
    Config: configStr,
    ChartType: chartType,
    'Id Regex': idRegex,
    'Legend Format': legendFormat,
  },
  outputs,
  onWidgetUpdate,
}: LineChartVizWidgetProps) {
  const look = useChartLook();
  const config = useMemo(() => {
    try {
      return JSON.parse(configStr!);
    } catch {
      console.error(`Invalid JSON for: Config`);
      return {};
    }
  }, [configStr]);
  const lines: LineData[] = useMemo(() => {
    const preData =
      series == undefined
        ? []
        : seriesToTimeseriesChartData(series, legendFormat!, false, idRegex!);
    return preData.map((d, i) => ({
      ...d,
      type:
        (config.series?.length == preData.length
          ? config.series[i].type
          : undefined) || chartType!,
      yAxis: config.yAxis?.length == preData.length ? i : undefined,
    }));
  }, [series, legendFormat, idRegex, config, chartType]);
  const option = useMemo(
    () => lineChartOption(lines, config, look, chartType ?? undefined),
    [lines, config, look, chartType]
  );

  // As in Highcharts, going back to the whole range clears the range: an empty one
  // The range's rows, sent only where they changed: the chart calls it again with each new
  // option while zoomed, so that new data under the zoom reaches the bricks that read it
  const onRange = (range: [number, number] | undefined) => {
    const selected = filterTimeseries(
      series!,
      range
        ? (timestamp) => timestamp >= range[0] && timestamp <= range[1]
        : () => false
    )!;
    if (sameValues(selected, outputs?.['Selected Range'])) return;
    onWidgetUpdate?.({ ...outputs, 'Selected Range': selected });
  };
  const onPlotClick = (chart: ECharts, x: number, pixel: [number, number]) => {
    const point = nearestPoint(lines, x, (index) => {
      const value = chart.convertFromPixel(
        { yAxisIndex: lines[index]!.yAxis ?? 0 },
        pixel[1]
      );
      return typeof value == 'number' ? value : undefined;
    });
    if (point === undefined) return;
    const selected = lines[point.series]!;
    onWidgetUpdate?.({
      ...outputs,
      'Selected Timestamp': new Date(point.timestamp),
      'Selection at Timestamp': filterTimeseries(
        series!,
        (timestamp) => timestamp == point.timestamp
      )!,
      'Selected Point': filterTimeseries(
        series!,
        (timestamp) => timestamp == point.timestamp,
        (symbol) => symbol == selected.originalName
      )!,
    });
  };

  return (
    <EChart
      option={option}
      look={look}
      legend
      onRange={onRange}
      range={rangeOfSelection(outputs?.['Selected Range'])}
      onPlotClick={onPlotClick}
    />
  );
}
