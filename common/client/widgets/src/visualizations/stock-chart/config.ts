import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const SECTION_ID_COLUMN_MAPPING = 'ID Column Mapping';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Stock Chart',
  icon: 'tabler:chart-candle',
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
      options: [{ value: '0', label: '0' }],
      info: {
        description: 'The series to display on the chart.',
      },
    },
    {
      name: 'ID Column Regexp',
      type: 'str',
      container: 'scalar',
      value: '^(?<symbol>.*)\\.(?<field>.*)$',
      section: SECTION_ID_COLUMN_MAPPING,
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
      name: 'Open Field',
      type: 'str',
      container: 'scalar',
      value: 'open',
      section: SECTION_ID_COLUMN_MAPPING,
      info: {
        description:
          'The name of the field that contains the open value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'High Field',
      type: 'str',
      container: 'scalar',
      value: 'high',
      section: SECTION_ID_COLUMN_MAPPING,
      info: {
        description:
          'The name of the field that contains the high value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'Low Field',
      type: 'str',
      container: 'scalar',
      value: 'low',
      section: SECTION_ID_COLUMN_MAPPING,
      info: {
        description:
          'The name of the field that contains the low value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'Close Field',
      type: 'str',
      container: 'scalar',
      value: 'close',
      section: SECTION_ID_COLUMN_MAPPING,
      info: {
        description:
          'The name of the field that contains the close value. Accepts string literal or regex format.',
      },
    },
    {
      name: 'Additional Lines',
      type: 'select',
      container: 'array',
      value: [],
      section: SECTION_ID_COLUMN_MAPPING,
      options: [],
      info: {
        description:
          'Additional fields to draw on the chart (besides open, high, low, close).',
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
export type StockChartVizWidgetProps = WidgetProps<typeof config>;
