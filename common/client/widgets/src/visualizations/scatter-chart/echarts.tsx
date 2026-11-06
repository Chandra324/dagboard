// The Scatter Chart on Apache ECharts, in the appearance's theme. It takes the same
// slots and settings as the Highcharts widget (in @microquant/widgets-highcharts): each series'
// points over time, with its trend line, and the Config's y axes and series' styles, as the Line
// Chart reads them. It sends the same output: a drag across the plot selects the points of a range
// of time.
import { useMemo } from 'react';
import {
  filterTimeseries,
  seriesToTimeseriesChartData,
} from '@microquant/model/dashboards/utils/timeseries-util';
import { LineChart, ScatterChart } from 'echarts/charts';
import {
  AriaComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { use, type EChartsCoreOption } from 'echarts/core';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';

import { useChartLook, type ChartLook } from '../../shared/chart-theme.ts';
import EChart from '../../shared/custom/EChart.tsx';
import {
  rangeOfSelection,
  sameValues,
} from '../../shared/utils/chart-utils.ts';
import { describeTimeSeries } from '../../shared/utils/chart-description.ts';
import { axisTitleOf, seriesOf } from '../../shared/utils/highcharts-config.ts';
import { lineChartOption, type LineData } from '../line-chart/echarts.tsx';
import type { ScatterChartVizWidgetProps } from './config.ts';

use([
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

// The markers Highcharts gives the series in turn, where the Config gives them none
const SYMBOLS = [
  { symbol: 'circle' },
  { symbol: 'diamond' },
  { symbol: 'rect' },
  { symbol: 'triangle' },
  { symbol: 'triangle', symbolRotate: 180 },
];

/**
 * The chart's option: the Line Chart's for its points and their trend lines, which share their
 * points' names, with Highcharts' markers in turn and its axis titles. As the Highcharts widget
 * sets them, the trend lines show no markers, unless the Config's series gives them some, and take
 * no clicks or tooltips.
 */
export function scatterChartOption(
  lines: readonly LineData[],
  config: unknown,
  look: ChartLook
): EChartsCoreOption {
  const option = lineChartOption(lines, config, look, 'scatter') as Record<
    string,
    unknown
  > & { yAxis: Record<string, unknown>[]; series: Record<string, unknown>[] };
  const styles = seriesOf(config);
  return {
    ...option,
    aria: {
      enabled: true,
      // Of the points, which the trend lines share their names with
      label: {
        description: describeTimeSeries(
          'scatter',
          lines.filter(({ type }) => type != 'line')
        ),
      },
    },
    yAxis: option.yAxis.map((axis, index) => ({
      ...axis,
      name: axisTitleOf(config, index),
    })),
    series: option.series.map((entry, index) =>
      lines[index]!.type != 'line'
        ? entry.type == 'scatter'
          ? { ...SYMBOLS[index % SYMBOLS.length], ...entry }
          : entry
        : {
            ...entry,
            showSymbol: styles[index]?.marker.enabled ?? false,
            silent: true,
            tooltip: { show: false },
          }
    ),
  };
}

export default function ScatterChartWidget({
  inputs: { '': series },
  outputs,
  settings: {
    Config: configStr,
    'Id Regex': idRegex,
    'Legend Format': legendFormat,
  },
  onWidgetUpdate,
}: ScatterChartVizWidgetProps) {
  const look = useChartLook();
  const config = useMemo(() => {
    try {
      return JSON.parse(configStr!);
    } catch {
      console.error(`Invalid JSON for: Config`);
      return {};
    }
  }, [configStr]);
  // Each series' trend line, of type `line`, then its points, which take the Config's series'
  // type, if it has one
  const lines: LineData[] = useMemo(() => {
    const styles = seriesOf(config);
    const data: {
      name: string;
      originalName: string;
      data: number[][];
      type?: string;
    }[] =
      series == undefined
        ? []
        : seriesToTimeseriesChartData(series, legendFormat!, true, idRegex!);
    return data.map((d, i) => ({
      ...d,
      type: d.type ?? styles[i]?.type ?? 'scatter',
    }));
  }, [series, legendFormat, idRegex, config]);
  const option = useMemo(
    () => scatterChartOption(lines, config, look),
    [lines, config, look]
  );

  // As the Line Chart does, going back to the whole range clears the selection
  // The range's rows, sent only where they changed: the chart calls it again with each new
  // option while zoomed, so that new data under the zoom reaches the bricks that read it
  const onRange = (range: [number, number] | undefined) => {
    const selected = filterTimeseries(
      series!,
      range
        ? (timestamp) => timestamp >= range[0] && timestamp <= range[1]
        : () => false
    )!;
    if (sameValues(selected, outputs?.['Selection at Timestamp'])) return;
    onWidgetUpdate?.({ ...outputs, 'Selection at Timestamp': selected });
  };

  return (
    <EChart
      option={option}
      look={look}
      legend
      onRange={onRange}
      range={rangeOfSelection(outputs?.['Selection at Timestamp'])}
      rangeOutput="Selection at Timestamp"
    />
  );
}
