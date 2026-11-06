import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';

/** What the app calls each kind of node: a function is a Logic Brick, and the widgets are Input and Viz Bricks. */
export const BRICK_NAMES: Record<NodeType['type'], string> = {
  function: 'Logic Brick',
  inpWidget: 'Input Brick',
  vizWidget: 'Viz Brick',
};
