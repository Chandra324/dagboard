import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Boolean Input',
  icon: 'tabler:toggle-left',
  inputs: [],
  outputs: [
    { name: '', type: 'bool', container: 'scalar', defaultValue: false },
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

export type SwitchInputWidgetProps = WidgetProps<typeof config>;
