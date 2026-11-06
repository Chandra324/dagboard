import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Period Input',
  icon: 'tabler:calendar-week',
  inputs: [],
  outputs: [{ name: '', type: 'str', container: 'scalar', defaultValue: null }],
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
export type PeriodInputWidgetProps = WidgetProps<typeof config>;
