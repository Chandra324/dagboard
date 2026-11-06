import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: '3D Surface Plot',
  icon: 'carbon:chart-3d',
  inputs: [{ name: '', type: 'float', container: 'series' }],
  outputs: [],
  settings: [
    {
      name: 'CSS',
      type: 'css',
      container: 'scalar',
      value: '',
      info: {
        description:
          'The CSS overrides to apply to the chart. It is recommended to use the `Settings` > `Config` for styling when possible.',
      },
    },
    {
      name: 'Column Names',
      type: 'str',
      container: 'scalarmap',
      value: [
        ['X', 'x'],
        ['Y', 'y'],
      ],
      disableKeys: true,
      allowAddEntry: false,
      allowRemoveEntry: false,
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
export type LineChartVizWidgetProps = WidgetProps<typeof config>;
