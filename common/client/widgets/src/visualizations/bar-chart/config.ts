import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  DEFAULT_ID_REGEX,
  DEFAULT_LEGEND_FORMAT,
} from '@microquant/model/dashboards/utils/timeseries-util';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Bar Chart',
  icon: 'tabler:chart-bar',
  inputs: [{ name: '', type: 'float', container: 'series' }],
  outputs: [
    {
      name: 'Selected Range',
      type: 'float',
      container: 'series',
    },
    {
      name: 'Selected Timestamp',
      type: 'datetime',
      container: 'scalar',
    },
    {
      name: 'Selection at Timestamp',
      type: 'float',
      container: 'series',
    },
    {
      name: 'Selected Point',
      type: 'float',
      container: 'series',
    },
  ],
  settings: [
    {
      name: 'Config',
      type: 'json',
      container: 'scalar',
      value: '{}',
      info: {
        description:
          'The options for the chart, as a JSON object that overrides its defaults: its title, axes, legend, tooltip, series and their styles.',
      },
    },
    {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
      value: '',
      info: {
        description:
          'The CSS overrides to apply to the chart. It is recommended to use the `Settings` > `Config` for styling when possible.',
      },
    },
    {
      name: 'ChartType',
      type: 'select',
      container: 'scalar',
      value: 'column',
      options: [
        { value: 'column', label: 'column' },
        { value: 'bar', label: 'bar' },
      ],
      info: {
        description: 'The type of chart to display.',
      },
    },
    {
      name: 'Id Regex',
      type: 'str',
      container: 'scalar',
      value: DEFAULT_ID_REGEX,
      schema: { format: 'regex' },
      info: {
        description:
          'The regex to map the ids within the series into groups which can be used in other settings.',
      },
    },
    {
      name: 'Legend Format',
      type: 'str',
      container: 'scalar',
      value: DEFAULT_LEGEND_FORMAT,
      info: {
        description: `The format string for the legend. Defaults to "${DEFAULT_LEGEND_FORMAT}"`,
      },
    },
  ],
  layout: {
    col: 0,
    row: 0,
    h: 4,
    w: 4,
  },
} as const);
export default config;
export type BarChartVizWidgetProps = WidgetProps<typeof config>;
