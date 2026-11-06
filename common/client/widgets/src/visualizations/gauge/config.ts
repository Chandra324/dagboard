import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Gauge',
  icon: 'tabler:gauge',
  inputs: [{ name: '', type: 'float', container: 'scalar' }],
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
      name: 'Subtitle',
      type: 'str',
      container: 'scalar',
      value: '',
      info: {
        description: 'The subtitle to display under the value.',
      },
    },
    {
      name: 'Value Format',
      type: 'str',
      container: 'scalar',
      value: '{y}',
      // a format with `{`, `y` and `}` in that order, such as `{y:.2f}`
      schema: {
        type: 'string',
        minLength: 1,
        pattern: '^.*\\{.*y.*\\}.*$',
        errorMessage: {
          type: 'Value format is required',
          minLength: 'Value format is required',
          pattern:
            'string must contain the following characters in the following order: `{ y }',
        },
      },
      info: {
        description: 'The format string for the value. Defaults to `{y}`',
      },
    },
    {
      name: 'Gauge Variant',
      type: 'select',
      container: 'scalar',
      value: 'solidgauge',
      options: [
        { value: 'solidgauge', label: 'Dial' },
        { value: 'bar', label: 'Bar' },
      ],
    },
  ],
  layout: {
    col: 0,
    row: 0,
    h: 2,
    w: 2,
  },
} as const);
export default config;
export type GaugeVizWidgetProps = WidgetProps<typeof config>;
