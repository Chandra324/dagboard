import { toDag } from '@microquant/model/dashboards/utils/converters/dag.converter';
import { castDraft } from 'immer';

import type { DagboardState, LoadingState } from '../dagboard-state.ts';
import { lockOnFn } from '../lock-queue.ts';
import { viewChanged, viewNodeIds } from '../view-nodes.ts';
import type { Cancellation } from './cancellation.ts';
import type { ComputeRun } from './compute-run.ts';
import type { RunEngineContext } from './engine-context.ts';

export type ResultsOnDemand = ReturnType<typeof createResultsOnDemand>;

/**
 * Results on demand, for an edition whose backend keeps the computations it runs: the nodes a
 * compute left out of its answer are read from its computation once the view shows them, or
 * computed again when the computation is gone. Without results on demand, nothing lacks results
 * and every read is a no-op.
 */
export function createResultsOnDemand(
  { get, set, store, lacking }: RunEngineContext,
  { computeNodes }: Pick<ComputeRun, 'computeNodes'>,
  { watchCancels }: Pick<Cancellation, 'watchCancels'>
) {
  // Whether a read of the nodes the view lacks waits for the lock
  let viewReadQueued = false;

  const showLoading = (nodeIds: number[], loadingState: LoadingState) =>
    set((state) => {
      nodeIds.forEach((id) => {
        state.nodeLoadingStates[id] = loadingState;
      });
    });

  // Reads the lacking ones of nodeIds and computes those whose computation is gone, under the
  // lock. Skipped once the dagboard's runs are cancelled. Never rejects.
  const readLacking = (nodeIds: number[], cancelled: () => boolean) =>
    readOrCompute(nodeIds, cancelled).catch((e) => {
      console.error('Error reading node results', e);
    });

  const readOrCompute = async (nodeIds: number[], cancelled: () => boolean) => {
    if (lacking === undefined) {
      return;
    }
    const { nodesById } = get();
    const ids = nodeIds.filter(
      (id) => lacking.has(id) && nodesById[id] !== undefined
    );
    if (ids.length === 0 || cancelled()) {
      return;
    }
    showLoading(ids, 'loading');
    let gone: number[];
    try {
      const read = await lacking.read(ids);
      set((state) => {
        read.read.forEach(({ nodeId, values, results }) => {
          state.valuesByNodeId[nodeId] = castDraft(values);
          state.resultsByNodeId[nodeId] = castDraft(results);
        });
      });
      gone = read.gone;
    } catch (e) {
      // the dagboard computes them instead
      console.error('Error reading node results', e);
      gone = ids;
    }
    const toCompute = gone.filter((id) => lacking.has(id));
    showLoading(
      ids.filter((id) => !toCompute.includes(id)),
      'idle'
    );
    if (toCompute.length === 0 || cancelled()) {
      return;
    }
    await computeNodes(toDag(get().nodesById, get().edges), toCompute);
  };

  // Reads the nodes the view shows and lacks, once the lock is free
  const readViewNodes = () => {
    if (
      viewReadQueued ||
      lacking === undefined ||
      !viewNodeIds(get()).some((id) => lacking.has(id))
    ) {
      return;
    }
    viewReadQueued = true;
    const cancelled = watchCancels();
    lockOnFn(() => {
      viewReadQueued = false;
      return readLacking(viewNodeIds(get()), cancelled);
    });
  };

  // The tab, the layout and a report change the view's nodes, and the view reads those it lacks
  store.subscribe((state, prev) => {
    if (viewChanged(state, prev)) {
      readViewNodes();
    }
  });

  /** Reads the nodes a compute left out of its answer: see the store's `readNodes` */
  const readNodes = async (
    nodeIds?: number[]
  ): Promise<Pick<DagboardState, 'valuesByNodeId' | 'resultsByNodeId'>> => {
    const lacks =
      lacking !== undefined &&
      (nodeIds === undefined
        ? lacking.nodeIds().length > 0
        : nodeIds.some((id) => lacking.has(id)));
    // with nothing to read, the debugger opens while a run goes on
    if (lacks) {
      const cancelled = watchCancels();
      await lockOnFn(() =>
        readLacking(nodeIds ?? lacking.nodeIds(), cancelled)
      );
    }
    const { valuesByNodeId, resultsByNodeId } = get();
    return { valuesByNodeId, resultsByNodeId };
  };

  return { readViewNodes, readNodes };
}
