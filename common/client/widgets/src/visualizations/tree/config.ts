import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Tree',
  icon: 'tabler:list-tree',
  inputs: [
    {
      name: '',
      type: 'unknown',
      container: 'dataframe',
    },
  ],
  outputs: [
    {
      name: 'Selection',
      type: 'unknown',
      container: 'dataframe',
    },
    {
      name: 'Selected Column',
      type: 'int',
      container: 'scalar',
    },
    {
      name: 'Selected Row',
      type: 'int',
      container: 'scalar',
    },
  ],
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
    h: 2,
    w: 3,
  },
} as const);
export default config;
export type TreeVizWidgetProps = WidgetProps<typeof config>;
