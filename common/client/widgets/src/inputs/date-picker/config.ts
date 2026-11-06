import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Date Picker',
  icon: 'tabler:calendar-event',
  inputs: [],
  outputs: [
    { name: '', type: 'date', container: 'scalar', defaultValue: null },
  ],
  settings: [
    {
      name: 'Use Current Date',
      type: 'bool',
      container: 'scalar',
      value: false,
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
export type DatePickerInputWidgetProps = WidgetProps<typeof config>;
