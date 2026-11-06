import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Multi Select',
  icon: 'tabler:list-check',
  inputs: [
    {
      name: 'Selections',
      type: 'str',
      container: 'array',
      fixtureValue: [],
    },
  ],
  outputs: [{ name: '', type: 'str', container: 'array', defaultValue: [] }],
  settings: [
    {
      name: 'Allow Creation of New Selections',
      type: 'bool',
      container: 'scalar',
      value: true,
    },
    {
      name: 'Allow Non-Unique Selections',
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
export type MultiSelectInputWidgetProps = WidgetProps<typeof config>;
