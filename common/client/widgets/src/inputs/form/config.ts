import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Form',
  icon: 'tabler:forms',
  inputs: [
    {
      name: 'Record',
      type: 'unknown',
      container: 'dataframe',
      // none until an arc brings one, rather than an empty table's columns
      defaultValue: [],
      info: {
        description:
          'A one-row table, such as a selected row, whose columns add fields after the Fields setting lists and whose values fill them.',
      },
    },
  ],
  // the record: a one-row table with a column for each field
  outputs: [
    { name: '', type: 'unknown', container: 'dataframe', defaultValue: [] },
  ],
  settings: [
    {
      name: 'Fields',
      type: 'json',
      container: 'scalar',
      value: '[]',
      info: {
        description:
          'The fields, in order: a JSON list of {name, label, type, required, options, min, max, pattern, help, placeholder, section}, or a JSON Schema of an object. A type is string, textarea, number, int, boolean, date, datetime, select or multiselect, and string by default. min and max limit a number, the length of a text or the count of choices; pattern is a regular expression a text must match.',
        codeExample:
          '[{"name": "amount", "label": "Amount", "type": "number", "required": true, "min": 0}, {"name": "side", "type": "select", "options": ["Buy", "Sell"]}]',
      },
    },
    {
      name: 'Live',
      type: 'bool',
      container: 'scalar',
      value: false,
      info: {
        description:
          'When ON, the record is sent as the user changes it, once it is valid. When OFF, it is sent on Submit, so the dagboard runs once.',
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
      name: 'Submit Label',
      type: 'str',
      container: 'scalar',
      value: 'Submit',
      info: {
        description: "The Submit button's text.",
      },
    },
    {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
      info: {
        description: 'The CSS overrides to apply to the Input Brick.',
      },
    },
  ],
} as const);

export default config;
export type FormInputWidgetProps = WidgetProps<typeof config>;
