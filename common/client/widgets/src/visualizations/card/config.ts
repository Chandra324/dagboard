import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Card',
  icon: 'tabler:id',
  inputs: [
    {
      name: '',
      type: 'unknown',
      container: 'dataframe',
      info: {
        description:
          'The records: a table, whose first row the card shows, with a row picker when it has more than one.',
      },
    },
  ],
  outputs: [
    {
      name: 'Record',
      type: 'unknown',
      container: 'dataframe',
      defaultValue: [],
      info: {
        description: 'The record as edited, a one-row table, sent on Save.',
      },
    },
    {
      name: 'Picked Row',
      type: 'unknown',
      container: 'dataframe',
      defaultValue: [],
      info: {
        description: 'The row the row picker shows, as a one-row table.',
      },
    },
  ],
  settings: [
    {
      name: 'Fields',
      type: 'json',
      container: 'scalar',
      value: '[]',
      info: {
        description:
          "The fields to show first, in order, with their labels, types and formats, as the Form's Fields setting lists them; the table's other columns follow. A format is a Numeral.js format for a number, such as 0,0.00, or a Moment.js format for a date.",
        codeExample:
          '[{"name": "price", "label": "Price", "format": "$0,0.00"}, {"name": "status", "type": "select", "options": ["Open", "Closed"]}]',
      },
    },
    {
      name: 'Title Field',
      type: 'str',
      container: 'scalar',
      value: '',
      info: {
        description: "The field whose value is the card's title.",
      },
    },
    {
      name: 'Image Field',
      type: 'str',
      container: 'scalar',
      value: '',
      info: {
        description:
          'The field whose value is an image to show at the top: a data: URL, or the address of an image the page may load.',
      },
    },
    {
      name: 'Highlight Fields',
      type: 'select',
      container: 'array',
      value: [],
      options: [],
      info: {
        description: 'The fields to show larger, above the others.',
      },
    },
    {
      name: 'Hide Fields',
      type: 'select',
      container: 'array',
      value: [],
      options: [],
      info: {
        description: 'The fields not to show.',
      },
    },
    {
      name: 'Mode',
      type: 'select',
      container: 'scalar',
      value: 'read-only',
      options: [
        { value: 'read-only', label: 'Read-only' },
        { value: 'editable', label: 'Editable' },
      ],
      info: {
        description:
          'Read-only shows the record. Editable shows it in a form whose Save sends it as the Record output.',
      },
    },
    {
      name: 'Allow Edit',
      type: 'bool',
      container: 'scalar',
      value: false,
      info: {
        description:
          'When ON, a read-only card has an Edit button that opens the record in a form, whose Save sends it as the Record output.',
      },
    },
    {
      name: 'Columns',
      type: 'select',
      container: 'scalar',
      value: '1',
      options: [
        { value: '1', label: 'One' },
        { value: '2', label: 'Two' },
      ],
      info: {
        description: 'Lays the fields out in one or two columns.',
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
    h: 3,
    w: 2,
  },
} as const);
export default config;
export type CardVizWidgetProps = WidgetProps<typeof config>;
