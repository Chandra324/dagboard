// The Bar Chart on Apache ECharts, in the appearance's theme. It takes the same
// slots and settings as the Highcharts widget (in @microquant/widgets-highcharts): its series over
// time as columns, or across for the `bar` chart type, stacked as the Config says, with the
// Config's y axes and each series' type and style, as the Line Chart reads them. It sends the same
// outputs: a drag across the plot selects a range, and a click on a bar its point.
import { useMemo } from 'react';
import {
  filterTimeseries,
  seriesToTimeseriesChartData,
} from '@microquant/model/dashboards/utils/timeseries-util';
import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  AriaComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { use, type ECElementEvent, type EChartsCoreOption } from 'echarts/core';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';

import { useChartLook, type ChartLook } from '../../shared/chart-theme.ts';
import EChart from '../../shared/custom/EChart.tsx';
import {
  rangeOfSelection,
  sameValues,
} from '../../shared/utils/chart-utils.ts';
import { describeTimeSeries } from '../../shared/utils/chart-description.ts';
import { zoomSelect } from '../../shared/utils/echarts-option.ts';
import {
  axisTitleOf,
  stackingOf,
} from '../../shared/utils/highcharts-config.ts';
import { lineChartOption, type LineData } from '../line-chart/echarts.tsx';
import type { BarChartVizWidgetProps } from './config.ts';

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

type Option = Record<string, unknown>;

// A series of the Line Chart's option, which the Bar Chart stacks and turns
interface Series extends Option {
  type: string;
  data: number[][];
  yAxisIndex: number;
  markLine?: { data: Option[] };
}

/**
 * Each point of the series that stack by percent as its share of its stack at its time, as
 * Highcharts draws them: the series of a type stack together, and their positive and negative
 * values apart. The other series keep their points.
 */
export function percentShares(
  series: readonly Pick<Series, 'type' | 'data'>[],
  stackings: readonly (string | undefined)[]
): number[][][] {
  const key = (type: string, time: number, value: number) =>
    `${type} ${time} ${value < 0 ? '-' : '+'}`;
  const totals = new Map<string, number>();
  series.forEach(({ type, data }, index) => {
    if (stackings[index] != 'percent') return;
    for (const [time, value] of data) {
      const at = key(type, time!, value!);
      totals.set(at, (totals.get(at) ?? 0) + value!);
    }
  });
  return series.map(({ type, data }, index) =>
    stackings[index] != 'percent'
      ? data
      : data.map(([time, value]) => {
          const total = Math.abs(totals.get(key(type, time!, value!))!);
          return [time!, total ? (100 * value!) / total : 0];
        })
  );
}

/**
 * The series' points with each series of a stack of bars given a point at every time of its stack,
 * in order of time, with no value where it has none. ECharts stacks series on a time axis by their
 * points' places, not their times, so without them a series missing a time would stack its later
 * bars on the bars of other times. Other series keep their points.
 */
function stackedByTime(
  series: readonly Pick<Series, 'type' | 'data'>[],
  stacks: readonly (string | undefined)[]
): (number | null)[][][] {
  const timesOf = new Map<string, Set<number>>();
  series.forEach(({ type, data }, index) => {
    const stack = stacks[index];
    if (type != 'bar' || stack === undefined) return;
    const times = timesOf.get(stack) ?? new Set<number>();
    for (const [time] of data) times.add(time!);
    timesOf.set(stack, times);
  });
  return series.map(({ type, data }, index) => {
    const times = timesOf.get(stacks[index]!);
    if (type != 'bar' || times === undefined) return data;
    const values = new Map(data.map(([time, value]) => [time!, value!]));
    return [...times]
      .sort((a, b) => a - b)
      .map((time) => [time, values.get(time) ?? null]);
  });
}

/**
 * The chart's option: the Line Chart's for its series, whose `column` and `bar` types draw bars,
 * stacked where the Config's `stacking` says, by value or by percent. The `bar` chart type turns
 * the chart, as Highcharts does: time runs down the side, from the earliest at the top, and the
 * values across.
 */
export function barChartOption(
  lines: readonly LineData[],
  config: unknown,
  look: ChartLook,
  chartType = 'column'
): EChartsCoreOption {
  const option = lineChartOption(lines, config, look, chartType) as Option & {
    xAxis: Option;
    yAxis: Option[];
    series: Series[];
  };
  const stackings = lines.map(({ type }) => stackingOf(config, type));
  const shares = percentShares(option.series, stackings);
  // Each series stacks with those of its type, by time
  const stacks = option.series.map((entry, index) =>
    stackings[index] === undefined ? undefined : entry.type
  );
  const points = stackedByTime(
    option.series.map((entry, index) => ({ ...entry, data: shares[index]! })),
    stacks
  );
  // As Highcharts stacks them, the first series of a stack on top
  const series = option.series.map((entry, index) =>
    stacks[index] === undefined
      ? entry
      : {
          ...entry,
          stack: stacks[index],
          stackOrder: 'seriesDesc',
          data: points[index]!,
        }
  );
  // As Highcharts' columns stand on zero, an axis with bars takes in zero, and a percent stack's
  // goes up to 100, unless the Config bounds it. Each axis is titled as on a Highcharts chart.
  const yAxis = option.yAxis.map((base, index) => {
    const axis: Option = { ...base, name: axisTitleOf(config, index) };
    const bars = series.flatMap((entry, at) =>
      entry.type == 'bar' && entry.yAxisIndex == index ? [stackings[at]] : []
    );
    if (!bars.length) return axis;
    const percent = bars.includes('percent');
    return {
      ...axis,
      scale: false,
      max: percent ? (axis.max ?? 100) : axis.max,
    };
  });
  const described = {
    ...option,
    aria: {
      enabled: true,
      label: { description: describeTimeSeries('bar', lines) },
    },
  };
  if (chartType != 'bar') return { ...described, yAxis, series };
  const zoom = zoomSelect() as Option & { feature: { dataZoom: Option } };
  return {
    ...described,
    toolbox: {
      ...zoom,
      feature: {
        dataZoom: {
          ...zoom.feature.dataZoom,
          xAxisIndex: 'none',
          yAxisIndex: 0,
        },
      },
    },
    xAxis: yAxis.map((axis) => ({
      ...axis,
      position: axis.position == 'right' ? 'top' : 'bottom',
      nameGap: 32,
    })),
    yAxis: { ...option.xAxis, inverse: true },
    series: series.map(({ yAxisIndex, markLine, data, ...entry }) => ({
      ...entry,
      xAxisIndex: yAxisIndex,
      yAxisIndex: 0,
      data: data.map(([time, value]) => [value!, time!]),
      markLine: markLine && {
        ...markLine,
        data: markLine.data.map(({ yAxis: value, ...line }) => ({
          ...line,
          xAxis: value,
        })),
      },
    })),
  };
}

export default function BarChartWidget({
  inputs: { '': series },
  outputs,
  settings: {
    'Id Regex': idRegex,
    'Legend Format': legendFormat,
    ChartType: chartType,
    Config: configStr,
  },
  onWidgetUpdate,
}: BarChartVizWidgetProps) {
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
    () => barChartOption(lines, config, look, chartType ?? undefined),
    [lines, config, look, chartType]
  );

  // As the Line Chart does, going back to the whole range clears the range: an empty one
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
  // As Highcharts' point click: the bar's time, and its series' point there. The time is the
  // option's point's, as a stack's series have a point at each of its times, which has no bar
  // where the series has no value.
  const onPointClick = ({
    componentType,
    seriesIndex,
    dataIndex,
  }: ECElementEvent) => {
    const line =
      componentType == 'series' && seriesIndex !== undefined
        ? lines[seriesIndex]
        : undefined;
    const point = (option as { series: { data: (number | null)[][] }[] })
      .series[seriesIndex!]?.data[dataIndex];
    const [timestamp, value] =
      chartType == 'bar' ? [point?.[1], point?.[0]] : [point?.[0], point?.[1]];
    if (line === undefined || timestamp == null || value == null) return;
    onWidgetUpdate?.({
      ...outputs,
      'Selected Timestamp': new Date(timestamp),
      'Selected Point': filterTimeseries(
        series!,
        (time) => time == timestamp,
        (symbol) => symbol == line.originalName
      )!,
      'Selection at Timestamp': filterTimeseries(
        series!,
        (time) => time == timestamp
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
      onPointClick={onPointClick}
    />
  );
}
