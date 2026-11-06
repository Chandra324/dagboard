import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Markdown',
  icon: 'tabler:markdown',
  inputs: [
    {
      name: '',
      type: 'markdown',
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
    h: 4,
    w: 4,
  },
} as const);
export default config;
export type MarkdownVizWidgetProps = WidgetProps<typeof config>;
