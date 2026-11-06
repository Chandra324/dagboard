// The mapping step's state: where each of the node's inputs and outputs goes on the new
// brick, which nodes it replaces, and what the replace would drop.
import { useState } from 'react';
import type {
  Edge,
  FunctionNode,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import {
  mapSlots,
  replaceBrick,
  type SlotMapping,
  type Wiring,
} from '@microquant/model/dashboards/utils/slot-mapping';
import { isEqual } from 'lodash-es';

/** The function nodes of `wiring` other than `nodeId` that use the brick `functionId`. */
function sameBrickNodes(
  wiring: Wiring,
  nodeId: number,
  functionId: string
): number[] {
  return Object.entries(wiring.nodesById)
    .filter(
      ([id, other]) =>
        Number(id) !== nodeId &&
        other.type === 'function' &&
        other.functionId === functionId
    )
    .map(([id]) => Number(id));
}

/**
 * The mapping of the node `nodeId` onto `next`, first as `mapSlots` maps it. It replaces
 * `fixed` when given, or else the node, and the others that use its brick once `everywhere`.
 */
export function useSlotMapping(
  wiring: Wiring,
  nodeId: number,
  next: FunctionNode,
  fixed: number[] | undefined
) {
  const node = wiring.nodesById[nodeId] as FunctionNode;
  const [mapping, setMapping] = useState<SlotMapping>(() =>
    mapSlots(node, next)
  );
  const others =
    fixed !== undefined ? [] : sameBrickNodes(wiring, nodeId, node.functionId);
  const [everywhere, setEverywhere] = useState(false);
  const nodeIds = fixed ?? (everywhere ? [nodeId, ...others] : [nodeId]);
  const preview = replaceBrick(wiring, nodeIds, next, mapping);
  const dropped = (edge: Edge) =>
    preview.dropped.edges.some((e) => isEqual(e, edge));
  // The new brick's inputs with no default that no slot of the node goes to
  const unfed = next.inputs.filter(
    (input) =>
      input.defaultValue === undefined &&
      !Object.values(mapping.inputs).includes(input.name)
  );
  const change = (side: keyof SlotMapping, from: string, to: string | null) =>
    setMapping((before) => ({
      ...before,
      [side]: { ...before[side], [from]: to },
    }));
  return {
    node,
    mapping,
    change,
    others,
    everywhere,
    setEverywhere,
    nodeIds,
    dropped,
    aliasesDropped: Object.keys(preview.dropped.aliases),
    unfed,
  };
}
