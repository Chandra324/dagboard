import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

export type DataframeSelectionMode =
  | 'cell'
  | 'range'
  | 'single-row'
  | 'multiple-rows'
  | 'single-col'
  | 'multiple-cols';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Drill Down Table',
  icon: 'tabler:table-down',
  inputs: [
    {
      name: '',
      type: 'unknown',
      container: 'dataframe',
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
      name: 'Group By',
      type: 'select',
      container: 'array',
      value: [],
      info: {
        description: 'Columns to group by.',
      },
    },
    {
      name: 'Expanded Groups',
      type: 'select',
      container: 'array',
      value: [],
      options: [{ label: 'All', value: 'all' }],
      info: {
        description:
          'The groups the table opens with expanded, each written <column>:<value>, such as "Region:Europe", and a nested group with the groups it is in, such as "Region:Europe>Country:France", which expands them too. "all" expands every group, and none, the default, opens every group collapsed. A PDF prints the groups the viewer has expanded, all their rows.',
      },
    },
    {
      name: 'Column Aggregations',
      type: 'str',
      container: 'scalarmap',
      value: [['', '']],
      info: {
        description:
          'Key - Value mapping of column names to aggregates. Supported aggregates are "sum", "mean", "median", "extent", "count", "min", "max", and "uniqueCount".',
        citations: [
          {
            sourceName: 'Numeral.js Format',
            sourceUrl: 'http://numeraljs.com/#format',
          },
        ],
      },
    },
    {
      name: 'Diverging Color Scale',
      type: 'select',
      container: 'array',
      value: [],
      info: {
        description:
          'Specify columns whereby you want a to display the text in a blue-red diverging color scale.',
      },
    },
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
      name: 'Selection Mode',
      type: 'select',
      container: 'scalar',
      value: 'single-row',
      options: [
        // { label: 'Cell', value: 'cell' },
        // { label: 'Range', value: 'range' },
        { label: 'Single Row', value: 'single-row' },
        // { label: 'Multiple Rows', value: 'multiple-rows' },
        // { label: 'Single Column', value: 'single-col' },
        // { label: 'Multiple Columns', value: 'multiple-cols' },
      ],
      info: {
        description:
          'Controls how users can select data in the table (Other selections are currently disabled).',
      },
    },
    {
      name: 'Hide Columns',
      type: 'select',
      container: 'array',
      value: [],
      options: [],
      info: {
        description: 'Columns to hide from the table.',
      },
    },
    // {
    //   name: 'Heatmap Columns',
    //   type: 'select',
    //   container: 'array',
    //   value: [],
    //   options: [],
    //   info: {
    //     description:
    //       "List the columns to apply a heatmap to. Entries may be a column name or zero-based column index (heatmap uses that column's own values), or in the form TARGET:SOURCE (target and source may each be a name or index). Use * to select all non-index numeric columns. If a column appears more than once, the last entry wins.",
    //   },
    // },
    // {
    //   name: 'Table-Wide Heatmap Scale',
    //   type: 'bool',
    //   container: 'scalar',
    //   value: false,
    //   info: {
    //     description:
    //       'When ON, all heatmap-enabled columns use one common min/max (global across the entire table). When OFF, each column is scaled independently.',
    //   },
    // },
    // {
    //   name: 'CSS',
    //   type: 'css',
    //   container: 'scalar',
    //   value: '',
    //   info: {
    //     description: 'The CSS overrides to apply to the Viz Brick.',
    //   },
    // },
  ],
  layout: {
    col: 0,
    row: 0,
    h: 4,
    w: 8,
  },
} as const);
export default config;
export type TableVizWidgetProps = WidgetProps<typeof config>;
