import type { WidgetProps } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { createWidgetConfig } from '../../createWidgetConfig.ts';

export const INPUT_SLOT_0 = 'Arcs';
const INPUT_SLOT_1 = 'Nodes';
export const OUTPUT_SLOT_0_SELECTED_NODE = 'Selected Node';

const config = createWidgetConfig({
  kind: 'visualization',
  subType: 'Network Graph',
  icon: 'tabler:chart-dots-3',
  inputs: [
    {
      name: INPUT_SLOT_0,
      type: 'unknown',
      container: 'dataframe',
    },
    {
      name: INPUT_SLOT_1,
      type: 'unknown',
      container: 'dataframe',
    },
  ],
  outputs: [
    {
      // The id of the node the viewer clicked, to drive other bricks
      name: OUTPUT_SLOT_0_SELECTED_NODE,
      type: 'str',
      container: 'scalar',
    },
  ],
  settings: [
    {
      name: 'Config',
      type: 'json',
      container: 'scalar',
      value: '{}',
      info: {
        description:
          'The options for the chart, as a JSON object that overrides its defaults: its title, axes, legend, tooltip, series and their styles.',
      },
    },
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
      name: 'Node Size Scale Factor',
      type: 'float',
      container: 'scalar',
      value: 8.0,
      info: {
        description:
          'The scale factor to apply to the node size. The default value is 8.0.',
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
export type NetworkGraphVizWidgetProps = WidgetProps<typeof config>;
