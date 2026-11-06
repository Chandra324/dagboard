import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

export const INPUT_SLOT_0 = '';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Rich Text',
  icon: 'tabler:file-text-spark',
  inputs: [
    {
      name: INPUT_SLOT_0,
      type: 'html',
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
export type RichTextVizWidgetProps = WidgetProps<typeof config>;
