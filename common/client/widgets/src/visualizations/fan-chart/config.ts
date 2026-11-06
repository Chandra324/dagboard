import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Fan Chart',
  icon: 'gravity-ui:chart-area-stacked',
  inputs: [
    {
      name: '',
      type: 'float',
      container: 'series',
    },
  ],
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
      name: 'Specific Series',
      type: 'select',
      container: 'array',
      value: ['0'],
      options: [{ label: '0', value: '0' }],
      info: {
        description: 'The series to display on the chart.',
      },
    },
    {
      name: 'ID Column Regexp',
      type: 'str',
      container: 'scalar',
      value: '^(?<symbol>.*)\\.(?<field>.*)$',
      section: 'Field Mapping',
      schema: { format: 'regex' },
      info: {
        description:
          "A regular expression that utilises name capturing to denote the time-series' id column structure.",
        citations: [
          {
            sourceName: 'MDN - Named capturing group',
            sourceUrl:
              'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Named_capturing_group',
          },
        ],
      },
    },
    {
      name: 'Main Field',
      type: 'str',
      container: 'scalar',
      value: 'main',
      section: 'Field Mapping',
      info: {
        description:
          'The name of the field that contains the main value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'Up Field',
      type: 'str',
      container: 'scalar',
      value: 'up',
      section: 'Field Mapping',
      info: {
        description:
          'The name of the field that contains the upper value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'Down Field',
      type: 'str',
      container: 'scalar',
      value: 'down',
      section: 'Field Mapping',
      info: {
        description:
          'The name of the field that contains the lower value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'Additional Lines',
      type: 'select',
      container: 'array',
      value: [],
      section: 'Field Mapping',
      options: [],
      info: {
        description:
          'Additional fields to draw on the chart (besides any up or down field).',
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
export type FanChartVizWidgetProps = WidgetProps<typeof config>;
