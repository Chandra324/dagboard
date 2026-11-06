import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Timeseries Heatmap',
  icon: 'tabler:chart-scatter',
  inputs: [
    {
      name: '',
      type: 'float',
      container: 'series',
    },
  ],
  outputs: [],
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
      name: 'Id Regex',
      type: 'str',
      container: 'scalar',
      value: '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
      schema: { format: 'regex' },
      info: {
        description:
          'The regex to map the ids within the series into groups which can be used in other settings.',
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
export type TimeseriesHeatmapVizWidgetProps = WidgetProps<typeof config>;
