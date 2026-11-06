import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

export const INPUT_SLOT_0 = '';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Series Table',
  icon: 'tabler:table-column',
  inputs: [
    {
      name: '',
      type: 'float',
      container: 'series',
    },
  ],
  outputs: [
    {
      name: 'Selected Values',
      type: 'unknown',
      container: 'dataframe',
    },
    {
      name: 'Selected Coordinates',
      type: 'unknown',
      container: 'dataframe',
    },
  ],
  settings: [
    {
      name: 'Column Formats',
      type: 'str',
      container: 'scalarmap',
      value: [['', '']],
      info: {
        description:
          'Key - Value mapping of column names to Numeral.js format string.',
        citations: [
          {
            sourceName: 'Numeral.js Format',
            sourceUrl: 'http://numeraljs.com/#format',
          },
        ],
      },
    },
    {
      name: 'Selection Mode',
      type: 'select',
      container: 'scalar',
      value: 'single-row',
      options: [
        { label: 'Cell', value: 'cell' },
        { label: 'Range', value: 'range' },
        { label: 'Single Row', value: 'single-row' },
        { label: 'Multiple Rows', value: 'multiple-rows' },
        { label: 'Single Column', value: 'single-col' },
        { label: 'Multiple Columns', value: 'multiple-cols' },
      ],
      info: {
        description: 'Controls how users can select data in the table.',
      },
    },
    {
      name: 'Hide Columns',
      type: 'select',
      container: 'array',
      value: [],
      info: {
        description: 'Columns to hide from the table.',
      },
    },
    {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
      value: '',
      info: {
        description: 'The CSS overrides to apply to the Viz Brick.',
      },
    },
  ],
  layout: {
    col: 0,
    row: 0,
    h: 2,
    w: 3,
  },
} as const);
export default config;
export type SeriesTableVizWidgetProps = WidgetProps<typeof config>;
