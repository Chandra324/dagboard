import { cartesianProductSnippet } from './dataframe/cartesian-product-snippet.ts';
import { dataframeSnippet } from './dataframe/heatmap-snippet.ts';
import { threeDsurfacePlotSnippet } from './series/3D-surface-plot-snippet.ts';
import { fanChartTimeseriesSnippet } from './series/fan-chart-snippet.ts';
import { ohlcTimeseriesSnippet } from './series/ohlc-timeseries-snippet.ts';
import { timeseriesHeatmapSnippet } from './series/timeseries-heatmap-snippet.ts';
import { timeseriesSnippet } from './series/timeseries-snippet.ts';
import type { SnippetDef } from './snippets.types.ts';

const seriesSnippets: SnippetDef[] = [
  {
    id: 'bar-chart-snippet',
    label: 'Bar Chart',
    code: timeseriesSnippet,
  },
  {
    id: 'histogram-chart-snippet',
    label: 'Histogram Chart',
    code: timeseriesSnippet,
  },
  {
    id: 'line-chart-snippet',
    label: 'Line Chart',
    code: timeseriesSnippet,
  },
  {
    id: 'scatter-chart-snippet',
    label: 'Scatter Chart',
    code: timeseriesSnippet,
  },
  {
    id: 'ohlc-timeseries-snippet',
    label: 'Stock Chart',
    code: ohlcTimeseriesSnippet,
  },
  {
    id: 'fan-chart-timeseries-snippet',
    label: 'Fan Chart',
    code: fanChartTimeseriesSnippet,
  },
  {
    id: 'timeseries-heatmap-snippet',
    label: 'Timeseries Heatmap',
    code: timeseriesHeatmapSnippet,
  },
  {
    id: '3d-surface-plot-snippet',
    label: '3D Surface Plot',
    code: threeDsurfacePlotSnippet,
  },
] as const;

const dataframeSnippets: SnippetDef[] = [
  {
    id: 'heatmap-snippet',
    label: 'Heatmap',
    code: dataframeSnippet,
  },
  {
    id: 'piechart-snippet',
    label: 'Pie Chart',
    code: dataframeSnippet,
  },
  {
    id: 'sunburst-chart-snippet',
    label: 'Sunburst Chart',
    code: cartesianProductSnippet,
  },
  {
    id: 'tree-snippet',
    label: 'Tree',
    code: cartesianProductSnippet,
  },
  {
    id: 'tree-map-snippet',
    label: 'Tree Map',
    code: cartesianProductSnippet,
  },
];

export const snippets: SnippetDef[] = [
  ...seriesSnippets,
  ...dataframeSnippets,
] as const;
