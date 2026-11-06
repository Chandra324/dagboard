import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Date Range',
  icon: 'tabler:calendar-month',
  inputs: [],
  outputs: [
    {
      name: 'from_date',
      type: 'date',
      container: 'scalar',
      defaultValue: null,
    },
    { name: 'to_date', type: 'date', container: 'scalar', defaultValue: null },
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
export type DateRangeInputWidgetProps = WidgetProps<typeof config>;
