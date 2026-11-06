import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const SETTING_NUMBER_FORMAT = 'Number Format';
// A const object rather than an enum, which erasableSyntaxOnly rejects, with a type of the same name
export const NUMBER_FORMATS = {
  NUMBER: '0,0',
  PERCENT: '0%',
  SCIENTIFIC: '0.00e+0',
  CURRENCY: '$0,0',
} as const;
export type NUMBER_FORMATS = (typeof NUMBER_FORMATS)[keyof typeof NUMBER_FORMATS];

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Int Output',
  icon: 'tabler:123',
  inputs: [{ name: '', type: 'int', container: 'scalar' }],
  outputs: [],
  settings: [
    {
      name: SETTING_NUMBER_FORMAT,
      type: 'select',
      container: 'scalar',
      value: NUMBER_FORMATS.NUMBER,
      info: {
        description: 'The format string for the value.',
        citations: [
          {
            sourceName: 'Numeral.js Format',
            sourceUrl: 'http://numeraljs.com/#format',
          },
        ],
      },
      options: [
        {
          value: NUMBER_FORMATS.NUMBER,
          label: `Number (${NUMBER_FORMATS.NUMBER})`,
        },
        {
          value: NUMBER_FORMATS.PERCENT,
          label: `Percent (${NUMBER_FORMATS.PERCENT})`,
        },
        {
          value: NUMBER_FORMATS.SCIENTIFIC,
          label: `Scientific (${NUMBER_FORMATS.SCIENTIFIC})`,
        },
        {
          value: NUMBER_FORMATS.CURRENCY,
          label: `Currency (${NUMBER_FORMATS.CURRENCY})`,
        },
      ],
      creatable: true,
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
    h: 1,
    w: 1,
  },
} as const);
export default config;
export type IntVizWidgetProps = WidgetProps<typeof config>;
