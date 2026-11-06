import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Int Input',
  icon: 'tabler:123',
  inputs: [],
  outputs: [{ name: '', type: 'int', container: 'scalar', defaultValue: 0 }],
  settings: [
    {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
      value: '',
      info: {
        description: 'The CSS overrides to apply to the Input Brick.',
      },
    },
  ],
} as const);

export default config;
export type IntInputWidgetProps = WidgetProps<typeof config>;
