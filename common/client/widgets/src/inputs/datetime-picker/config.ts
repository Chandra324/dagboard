import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'DateTime Picker',

  icon: 'tabler:calendar-event',
  inputs: [],
  outputs: [
    { name: '', type: 'datetime', container: 'scalar', defaultValue: null },
  ],
  settings: [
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
export type DateTimeInputWidgetProps = WidgetProps<typeof config>;
