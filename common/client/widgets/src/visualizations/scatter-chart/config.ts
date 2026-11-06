import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Scatter Chart',
  icon: 'tabler:chart-bubble',
  inputs: [
    {
      name: '',
      type: 'float',
      container: 'series',
    },
  ],
  outputs: [
    { name: 'Selection at Timestamp', type: 'float', container: 'series' },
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
    {
      name: 'Legend Format',
      type: 'str',
      container: 'scalar',
      value: '{symbol}{.field}',
      info: {
        description: `The format string for the legend. Defaults to "{symbol}{.field}"`,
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
export type ScatterChartVizWidgetProps = WidgetProps<typeof config>;
