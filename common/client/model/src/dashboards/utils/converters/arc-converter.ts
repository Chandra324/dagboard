import type { ArcJson } from '@microquant/contracts/shared/dag';

import type { Edge } from '../../types/DashboardWrapper.ts';

export function toArc(edge: Edge): ArcJson {
  return {
    source: { nodeId: edge.sourceNodeId, slotKey: edge.sourceVariableName },
    target: { nodeId: edge.targetNodeId, slotKey: edge.targetVariableName },
  };
}
