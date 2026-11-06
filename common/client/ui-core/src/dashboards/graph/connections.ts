// What the graph editor lets connect: slots of the same data type, with no cycle.
import { t } from '@microquant/model/core/i18n/locale';
import type {
  Edge as DagboardEdge,
  NodeType as DagboardNode,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { closesCycle } from '@microquant/model/dashboards/utils/closes-cycle';
import { slotsMatch } from '@microquant/model/dashboards/utils/slot-mapping';

/** The slots of each node that a wire being drawn can end at */
export type MatchingSlots = Record<number, { inputs: string[]; outputs: string[] }>;

/**
 * Why the graph editor refuses to add `edge`, or undefined when it can add it. The slots' data
 * types must match, and the edge mustn't close a cycle.
 */
export function connectionRefusal(
  nodesById: Record<number, DagboardNode>,
  edges: DagboardEdge[],
  edge: DagboardEdge
): { title: string; message: string } | undefined {
  const sourceNodeOutput = nodesById[edge.sourceNodeId]?.outputs.find(
    (output) => output.name == edge.sourceVariableName
  );
  const targetNodeInput = nodesById[edge.targetNodeId]?.inputs.find(
    (input) => input.name == edge.targetVariableName
  );
  if (!slotsMatch(sourceNodeOutput, targetNodeInput)) {
    return {
      title: t('Data type mismatch'),
      message: t('The data types of the source and target nodes do not match.'),
    };
  }
  if (closesCycle(edges, edge)) {
    return {
      title: t('Cycle not allowed'),
      message: t(
        "This connection would make a cycle in the graph, which a dagboard can't have."
      ),
    };
  }
  return undefined;
}

/**
 * The slots of the other nodes that a wire drawn from a node's slot can end at: from an output
 * (`source`), the inputs whose data types match it, and from an input (`target`), the outputs
 */
export function matchingSlots(
  nodesById: Record<number, DagboardNode>,
  nodeId: number,
  slot: string,
  type: 'source' | 'target'
): MatchingSlots {
  const node = nodesById[nodeId];
  const output =
    type === 'source'
      ? node?.outputs.find((output) => output.name == slot)
      : undefined;
  const input =
    type === 'target'
      ? node?.inputs.find((input) => input.name == slot)
      : undefined;
  const matching: MatchingSlots = {};
  Object.entries(nodesById)
    .filter(([otherId]) => Number(otherId) !== nodeId)
    .forEach(([otherId, other]) => {
      const slots =
        type === 'source'
          ? {
              inputs: other.inputs
                .filter((input) => slotsMatch(output, input))
                .map((input) => input.name),
              outputs: [],
            }
          : {
              inputs: [],
              outputs: other.outputs
                .filter((output) => slotsMatch(output, input))
                .map((output) => output.name),
            };
      if (slots.inputs.length > 0 || slots.outputs.length > 0) {
        matching[Number(otherId)] = slots;
      }
    });
  return matching;
}
