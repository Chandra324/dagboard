import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Text Output',
  icon: 'tabler:typography',
  inputs: [
    {
      name: '',
      type: 'str',
      container: 'scalar',
    },
  ],
  outputs: [],
  settings: [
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
    w: 1,
  },
} as const);
export default config;
export type TextVizWidgetProps = WidgetProps<typeof config>;
