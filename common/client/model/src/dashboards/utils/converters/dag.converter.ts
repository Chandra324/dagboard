import type {
  ArcJson,
  DAGJson,
  NodeJson,
} from '@microquant/contracts/shared/dag';

import { FN_SETTING_TIMEOUT_MS } from '../../../core/utils/constants.ts';
import type {
  Edge,
  FunctionNode,
  NodeType,
} from '../../types/DashboardWrapper.ts';
import {
  findDependantNodes,
  findParentNodes,
} from '../wrapped-dashboard-utils.ts';
import { toArc } from './arc-converter.ts';
import { toNamedInputSpec } from './named-input-spec-converter.ts';
import { toNamedOutputSpec } from './named-output-spec-converter.ts';

/**
 * Returns a protobuf dag from the edges and nodes and iff a root node is specified it will return a sub-dag: the root,
 * its descendants and every node upstream of them
 *
 * @param nodesById - a map of node id to node
 * @param edges - a list of edges
 * @param rootNodeId - the id of the root node (if not provided, all nodes will be included)
 */
export function toDag(
  nodesById: Record<number, NodeType>,
  edges: Edge[],
  rootNodeId?: number
): DAGJson {
  const dependantNodes =
    rootNodeId != undefined
      ? findDependantNodes(edges, rootNodeId)
      : Object.keys(nodesById).map((id) => parseInt(id));
  // A root's descendants, with every node feeding them, the root's own wired inputs included: a
  // Logic Brick's refresh runs from it with the inputs it has
  const parentNodes =
    rootNodeId != undefined
      ? [
          ...new Set(
            dependantNodes.flatMap((nodeId) => findParentNodes(edges, nodeId))
          ),
        ]
      : dependantNodes;
  const arcs: ArcJson[] = edges
    .filter(
      (e) =>
        parentNodes.includes(e.sourceNodeId) &&
        parentNodes.includes(e.targetNodeId)
    )
    .map(toArc);
  const nodes: Record<string, NodeJson> = parentNodes.reduce(
    (m: Record<string, NodeJson>, nodeId) => {
      const node = nodesById[nodeId]!;
      const { inputs: _inputs, outputs: _outputs, type } = node;
      const outputs = _outputs.map(toNamedOutputSpec);
      const inputs = _inputs
        .filter((i) => {
          // only include inputs of they are necessary (ie. they have an arc going into them)
          return (
            i.fixtureValue != undefined ||
            i.defaultValue != undefined ||
            arcs.find(
              (a) => a.target?.nodeId == nodeId && a.target?.slotKey == i.name
            ) != undefined
          );
        })
        .map(toNamedInputSpec);

      if (type === 'function') {
        // Every compute gives the brick the timeout the stored DAG gives its first run
        const timeoutMilliseconds = functionTimeoutMilliseconds(node);
        m[nodeId] = {
          function: {
            functionId: node.functionId,
            inputs,
            outputs,
            ...(timeoutMilliseconds > 0 && { timeoutMilliseconds }),
          },
        };
      } else if (type === 'inpWidget' || type == 'vizWidget') {
        m[nodeId] = { widget: { inputs, outputs } };
      }
      return m;
    },
    {}
  );

  return { arcs, nodes };
}

/** The node's timeout setting, in ms, or 0, the engine's default, when it has none. */
function functionTimeoutMilliseconds({ settings }: FunctionNode): number {
  const setting = settings.find(
    ({ name, container, type }) =>
      name === FN_SETTING_TIMEOUT_MS && container == 'scalar' && type == 'int'
  );
  const value = Number(setting?.value);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
