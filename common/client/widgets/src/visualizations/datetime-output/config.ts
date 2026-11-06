import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'DateTime Output',
  icon: 'tabler:calendar',
  inputs: [{ name: '', type: 'datetime', container: 'scalar' }],
  outputs: [],
  settings: [
    {
      name: 'Format',
      type: 'str',
      container: 'scalar',
      value: 'YYYY-MM-DD HH:mm:ss',
      info: {
        description: 'Moment.js format string for the date and time.',
        citations: [
          {
            sourceName: 'Moment.js Format',
            sourceUrl: 'https://momentjs.com/docs/#/displaying/format/',
            sourceIcon: 'logos:momentjs',
          },
        ],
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
    h: 1,
    w: 3,
  },
} as const);
export default config;
export type DatetimeVizWidgetProps = WidgetProps<typeof config>;
