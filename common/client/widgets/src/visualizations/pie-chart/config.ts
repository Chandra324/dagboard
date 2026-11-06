import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Pie Chart',
  icon: 'tabler:chart-pie',
  inputs: [
    {
      name: '',
      type: 'unknown',
      container: 'dataframe',
    },
  ],
  outputs: [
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
      name: 'Value Column Name',
      type: 'str',
      container: 'scalar',
      value: 'value',
      info: {
        description: 'The name/header of the value column.',
      },
    },
    {
      name: 'Color Value Column Name',
      type: 'str',
      container: 'scalar',
      value: 'color_value',
      info: {
        description:
          'The name/header of the color value column, if one exists.',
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
export type PieChartVizWidgetProps = WidgetProps<typeof config>;
