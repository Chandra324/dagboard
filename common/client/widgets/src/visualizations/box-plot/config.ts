import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Box Plot',
  icon: 'tabler:adjustments-alt',
  inputs: [{ name: '', type: 'float', container: 'multimap' }],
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
  ],
  layout: {
    col: 0,
    row: 0,
    h: 4,
    w: 4,
  },
} as const);
export default config;
export type BoxPlotVizWidgetProps = WidgetProps<typeof config>;
