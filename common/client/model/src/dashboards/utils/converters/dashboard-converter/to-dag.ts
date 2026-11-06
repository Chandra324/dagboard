import type {
  ArcJson,
  NodeJson,
  VertexJson,
} from '@microquant/contracts/shared/dag';

import {
  FN_SETTING_REFRESH_NAME,
  FN_SETTING_TIMEOUT_MS,
} from '../../../../core/utils/constants.ts';
import type {
  DashboardWrapper,
  FunctionNode,
} from '../../../types/DashboardWrapper.ts';
import { refreshMilliseconds as refreshIntervalMilliseconds } from '../../refresh-interval.ts';
import { toArc } from '../arc-converter.ts';
import { toNamedInputSpec } from '../named-input-spec-converter.ts';
import { toNamedOutputSpec } from '../named-output-spec-converter.ts';

// The DAG of a dagboard to save: its arcs and nodes, with the ones studio kept as they were loaded.

/** The edges as arcs, then the kept arcs whose nodes are both still there. */
export function toArcs(
  edges: DashboardWrapper['edges'],
  nodesById: DashboardWrapper['nodesById'],
  kept: DashboardWrapper['kept']
): ArcJson[] {
  // a kept arc is saved while the nodes at both its ends still exist
  const hasNode = (vertex?: VertexJson) => {
    const nodeId = vertex?.nodeId ?? 0;
    return nodesById[nodeId] != undefined || kept?.nodes[nodeId] != undefined;
  };
  return [
    ...edges.map(toArc),
    ...(kept?.arcs || []).filter(
      (arc) => hasNode(arc.source) && hasNode(arc.target)
    ),
  ];
}

/** The kept nodes, then studio's, each by its id. */
export function toNodes(
  nodesById: DashboardWrapper['nodesById'],
  kept: DashboardWrapper['kept']
): Record<string, NodeJson> {
  return Object.entries(nodesById).reduce(
    (m: Record<string, NodeJson>, [nodeId, node]) => {
      const { inputs: nodeInputs, outputs: nodeOutputs } = node;
      const outputs = nodeOutputs.map(toNamedOutputSpec);
      const inputs = nodeInputs.map(toNamedInputSpec);

      if (node.type === 'function') {
        const { functionId, settings } = node;
        m[nodeId] = {
          function: {
            functionId,
            inputs,
            outputs,
            ...functionTimings(settings),
          },
        };
      } else if (node.type === 'inpWidget' || node.type === 'vizWidget') {
        m[nodeId] = { widget: { inputs, outputs } };
      }
      return m;
    },
    { ...kept?.nodes }
  );
}

/**
 * A function node's refresh interval and timeout, in milliseconds, from its settings, or 0 for one
 * it doesn't set.
 */
function functionTimings(settings: FunctionNode['settings']): {
  refreshMilliseconds: number;
  timeoutMilliseconds: number;
} {
  let refreshMilliseconds = 0;
  let timeoutMilliseconds = 0;
  settings.forEach(({ name, container, type, value }) => {
    if (container == 'scalar' && type == 'int') {
      if (name === FN_SETTING_REFRESH_NAME) {
        // front-end's seconds to backend's ms, an int32, so at most 24 days
        refreshMilliseconds = refreshIntervalMilliseconds(value);
      } else if (name === FN_SETTING_TIMEOUT_MS)
        timeoutMilliseconds = value || 0;
    }
  });
  return { refreshMilliseconds, timeoutMilliseconds };
}
