import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Histogram',
  icon: 'tabler:chart-histogram',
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
      value: JSON.stringify({
        yAxis: [
          {
            title: {
              text: '',
            },
            opposite: true,
          },
          { title: { text: 'Histogram' } },
        ],
      }),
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
      name: 'Bandwidth Factor',
      type: 'float',
      container: 'scalar',
      value: 1,
      info: {
        description: 'The bandwidth factor for the kernel density estimation.',
      },
    },
    {
      name: 'Number of Bins',
      type: 'int',
      container: 'scalar',
      value: 8,
      info: {
        description: 'Number of bins in the histogram.',
      },
    },
    {
      name: 'Show KDE',
      type: 'bool',
      container: 'scalar',
      value: true,
    },
    {
      name: 'Show Normal Distribution',
      type: 'bool',
      container: 'scalar',
      value: false,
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
export type HistogramVizWidgetProps = WidgetProps<typeof config>;
