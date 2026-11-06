import { toDag } from '@microquant/model/dashboards/utils/converters/dag.converter';

import { nodeIdentities } from '../node-runs.ts';
import { widgetFixtures } from '../run-requests.ts';
import type { RunEngineContext } from './engine-context.ts';

export type NodeIdentities = ReturnType<typeof createNodeIdentities>;

/**
 * What each node's results came from. A node's identity is what it is computed from, and a node
 * whose results came from an identity it no longer has hasn't run as it is.
 */
export function createNodeIdentities({
  get,
  runSeqByNodeId,
  ranIdentities,
  removedNodeIds,
  lacking,
}: RunEngineContext) {
  // The dagboard's whole DAG as it is now, and what each of its nodes is computed from
  const currentIdentities = () => {
    const { nodesById, edges, widgetValuesById } = get();
    const dag = toDag(nodesById, edges);
    return {
      dag,
      identities: nodeIdentities(dag, widgetFixtures(dag, widgetValuesById)),
    };
  };

  // Notes that the node's results came from `identity`, or from nothing it still is
  const noteRan = (nodeId: number, identity: string | undefined) => {
    if (identity === undefined) {
      ranIdentities.delete(nodeId);
    } else {
      ranIdentities.set(nodeId, identity);
    }
  };

  /**
   * Forgets the runs of the nodes just removed: a run still going on for one gives its id,
   * which the next node added may get, nothing, and none of them counts as run or as lacking.
   */
  const forgetRuns = (nodeIds: number[]) => {
    nodeIds.forEach((nodeId) => {
      runSeqByNodeId.delete(nodeId);
      ranIdentities.delete(nodeId);
      lacking?.answered(nodeId);
      removedNodeIds.add(nodeId);
    });
  };

  /**
   * Whether the dagboard has any of the nodes the edits removed again, as once Discard puts
   * them back. It forgets them then, as the edits are gone.
   */
  const removedNodesRestored = (): boolean => {
    const restored = [...removedNodeIds].some(
      (nodeId) => get().nodesById[nodeId] !== undefined
    );
    removedNodeIds.clear();
    return restored;
  };

  return { currentIdentities, noteRan, forgetRuns, removedNodesRestored };
}
