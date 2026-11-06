import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Heatmap',
  icon: 'tabler:table-filled',
  inputs: [
    {
      name: '',
      type: 'unknown',
      container: 'dataframe',
    },
  ],
  outputs: [],
  settings: [
    {
      name: 'Column Formats',
      type: 'str',
      container: 'scalarmap',
      value: [['', '']],
      info: {
        description:
          'Key - Value mapping of column names to formats. Formats can be "sparkline" or "sparkbar" to display a serialized number array "[1, 2, 3]" as a graph, or a Numeral.js format string.',
        citations: [
          {
            sourceName: 'Numeral.js Format',
            sourceUrl: 'http://numeraljs.com/#format',
          },
        ],
      },
    },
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
export type HeatmapVizWidgetProps = WidgetProps<typeof config>;
