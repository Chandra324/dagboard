import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'input',
  subType: 'Float Input',
  icon: 'tabler:decimal',
  inputs: [],
  // A new Float Input starts at NaN, which the dagboard gives a float with no default,
  // as JSON has no NaN
  outputs: [{ name: '', type: 'float', container: 'scalar' }],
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
export type FloatInputWidgetProps = WidgetProps<typeof config>;
