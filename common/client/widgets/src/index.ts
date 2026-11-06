import type { WidgetModule } from './WidgetModule.ts';
import booleanInput from './inputs/boolean-input/index.ts';
import datePicker from './inputs/date-picker/index.ts';
import dateRange from './inputs/date-range/index.ts';
import datetimePicker from './inputs/datetime-picker/index.ts';
import floatInput from './inputs/float-input/index.ts';
import form from './inputs/form/index.ts';
import intInput from './inputs/int-input/index.ts';
import multiSelect from './inputs/multi-select/index.ts';
import periodInput from './inputs/period-input/index.ts';
import singleSelect from './inputs/single-select/index.ts';
import textInput from './inputs/text-input/index.ts';
import surfacePlot3d from './visualizations/3d-surface-plot/index.ts';
import agGrid from './visualizations/ag-grid/index.ts';
import barChart from './visualizations/bar-chart/index.ts';
import boxPlot from './visualizations/box-plot/index.ts';
import card from './visualizations/card/index.ts';
import dateOutput from './visualizations/date-output/index.ts';
import datetimeOutput from './visualizations/datetime-output/index.ts';
import drillDownTable from './visualizations/drill-down-table/index.ts';
import fanChart from './visualizations/fan-chart/index.ts';
import floatOutput from './visualizations/float-output/index.ts';
import gauge from './visualizations/gauge/index.ts';
import heatmap from './visualizations/heatmap/index.ts';
import histogram from './visualizations/histogram/index.ts';
import image from './visualizations/image/index.ts';
import intOutput from './visualizations/int-output/index.ts';
import lineChart from './visualizations/line-chart/index.ts';
import markdown from './visualizations/markdown/index.ts';
import networkGraph from './visualizations/network-graph/index.ts';
import pieChart from './visualizations/pie-chart/index.ts';
import regressionChart from './visualizations/regression-chart/index.ts';
import richText from './visualizations/rich-text/index.ts';
import scatterChart from './visualizations/scatter-chart/index.ts';
import seriesTable from './visualizations/series-table/index.ts';
import singleHistogram from './visualizations/single-histogram/index.ts';
import stockChart from './visualizations/stock-chart/index.ts';
import sunburstChart from './visualizations/sunburst-chart/index.ts';
import table from './visualizations/table/index.ts';
import textOutput from './visualizations/text-output/index.ts';
import timeseriesHeatmap from './visualizations/timeseries-heatmap/index.ts';
import tree from './visualizations/tree/index.ts';
import treeMap from './visualizations/tree-map/index.ts';

export type { WidgetComponentType, WidgetModule } from './WidgetModule.ts';

/**
 * The default widgets, compiled into both editions: every input and visualization widget, each from its own folder.
 * ui-core gives them to the dagboards through its widget registry. A new widget is a new folder and a line here.
 */
export const defaultWidgets: readonly WidgetModule[] = [
  booleanInput,
  datePicker,
  dateRange,
  datetimePicker,
  floatInput,
  form,
  intInput,
  multiSelect,
  periodInput,
  singleSelect,
  textInput,
  surfacePlot3d,
  agGrid,
  barChart,
  boxPlot,
  card,
  dateOutput,
  datetimeOutput,
  drillDownTable,
  fanChart,
  floatOutput,
  gauge,
  heatmap,
  histogram,
  image,
  intOutput,
  lineChart,
  markdown,
  networkGraph,
  pieChart,
  regressionChart,
  richText,
  scatterChart,
  seriesTable,
  singleHistogram,
  stockChart,
  sunburstChart,
  table,
  textOutput,
  timeseriesHeatmap,
  tree,
  treeMap,
];
