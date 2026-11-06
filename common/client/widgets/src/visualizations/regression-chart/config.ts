import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Regression Chart',
  icon: 'flat-color-icons:scatter-plot',
  inputs: [
    {
      name: 'X',
      type: 'float',
      container: 'series',
    },
    {
      name: 'Y',
      type: 'float',
      container: 'series',
    },
    {
      name: 'Estimated Y',
      type: 'float',
      container: 'series',
      // An empty series until an arc brings one, so that the chart can draw points alone, such
      // as groups' points
      defaultValue: [],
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
      name: 'Display Errorbars',
      type: 'bool',
      container: 'scalar',
      value: false,
      info: {
        description: 'Display error bars on the chart.',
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
export type RegressionChartVizWidgetProps = WidgetProps<typeof config>;
