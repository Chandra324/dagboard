import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Single Select',
  icon: 'tabler:list',
  inputs: [
    {
      name: 'Selections',
      type: 'str',
      container: 'array',
      fixtureValue: [],
    },
  ],
  outputs: [{ name: '', type: 'str', container: 'scalar', defaultValue: null }],
  settings: [
    {
      name: 'Allow Creation of New Selections',
      type: 'bool',
      container: 'scalar',
      value: true,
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
export type SelectInputWidgetProps = WidgetProps<typeof config>;
