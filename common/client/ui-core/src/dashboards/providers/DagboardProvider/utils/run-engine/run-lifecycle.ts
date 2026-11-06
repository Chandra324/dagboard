import { statusOfRejection } from '@microquant/api-core';
import type { StreamedNodeResultsJson } from '@microquant/contracts/shared/dag';
import { t } from '@microquant/model/core/i18n/locale';
import type { Draft } from 'immer';

import { nodeResultsConverter } from '../computeDag.ts';
import type { DagboardState } from '../dagboard-state.ts';
import {
  decidedNodeIds,
  functionIdsOf,
  unreachedBelow,
} from '../run-requests.ts';
import { RunProgress, type RunOutcome } from '../runProgress.ts';
import type {
  RunEngineContext,
  RunRequest,
  StartedRun,
} from './engine-context.ts';
import type { NodeIdentities } from './node-identities.ts';
import type { RunStates } from './run-states.ts';

const computeErrorMessage = () =>
  t(
    "Couldn't compute the dagboard. Run it again, or contact support if it continues."
  );

export type RunLifecycle = ReturnType<typeof createRunLifecycle>;

/**
 * A run, from its start to its end: it starts on its request's nodes, takes in its stream's
 * results as they arrive, and ends done, cancelled or failed, keeping what each node's results
 * came from.
 */
export function createRunLifecycle(
  ctx: RunEngineContext,
  { currentIdentities, noteRan }: NodeIdentities,
  { showRun, showStates }: RunStates
) {
  const { set, runsInProgress, runSeqByNodeId, lacking } = ctx;
  let lastRunSeq = 0;

  // Starts a run of the request, which becomes the last run of each of its nodes
  const startRun = (request: RunRequest): StartedRun => {
    const seq = ++lastRunSeq;
    const controller = new AbortController();
    const { identities } = currentIdentities();
    const progress = new RunProgress(request.dag);
    const run: StartedRun = {
      request,
      record: {
        seq,
        functionIds: functionIdsOf(request.dag),
        nodeCount: progress.nodeIds.length,
        doneCount: 0,
        failedCount: 0,
        resultNodeIds: [],
        startedAt: Date.now(),
      },
      controller,
      progress,
      convert: nodeResultsConverter(request.dag),
      identities,
      quiet: new Set(request.quietNodeIds ?? []),
      results: {},
      owns: (nodeId) => runSeqByNodeId.get(nodeId) === seq,
    };
    runsInProgress.set(seq, run);
    progress.nodeIds.forEach((id) => runSeqByNodeId.set(id, seq));
    set((state) => {
      state.computeErrorMessage = null;
      showStates(state, run);
    });
    return run;
  };

  // Takes in an item of the run's stream: the computation's id, or a node's results, which
  // change the node unless a later run started on it
  const takeStreamItem = (run: StartedRun, item: StreamedNodeResultsJson) => {
    if (item.computationUuid !== undefined) {
      run.record.computationUuid = item.computationUuid;
      set((state) => showRun(state, run.record));
    }
    if (item.results === undefined) {
      return;
    }
    const nodeId = item.results.id ?? 0;
    const converted = run.convert(item.results);
    run.progress.finish(nodeId, converted.results.error !== undefined);
    run.results[nodeId] = converted.results;
    run.record.resultNodeIds.push(nodeId);
    const tookMs = Date.now() - run.record.startedAt;
    if (run.owns(nodeId)) {
      lacking?.answered(nodeId);
      noteRan(nodeId, run.identities.get(nodeId));
    }
    set((state) => {
      if (run.owns(nodeId)) {
        run.request.applyResults(state, nodeId, converted, run.results);
        state.resultsAt = Date.now();
        state.nodeRunMs[nodeId] = tookMs;
        state.nodeRunAt[nodeId] = state.resultsAt;
      }
      showStates(state, run);
    });
  };

  // Ends the run as `outcome`, showing each node's state then, with `andThen`'s changes
  const endRun = (
    run: StartedRun,
    outcome: RunOutcome,
    andThen?: (state: Draft<DagboardState>) => void
  ) => {
    runsInProgress.delete(run.record.seq);
    run.record.outcome = outcome;
    run.record.endedAt = Date.now();
    set((state) => {
      showStates(state, run, outcome);
      andThen?.(state);
      run.request.onEnd?.(state);
    });
  };

  // Ends a run whose stream ended. The nodes its answer decides but left out lose the results
  // they had, and are read from its computation, or computed, when shown.
  const endDone = (run: StartedRun, outputNodes: number[] | undefined) => {
    const { dag, subdagRoots, decidesNodeIds } = run.request;
    if (run.record.computationUuid !== undefined) {
      ctx.lastComputationUuid = run.record.computationUuid;
    }
    const decided = decidedNodeIds(
      dag,
      run.progress.nodeIds,
      subdagRoots,
      decidesNodeIds
    );
    const leftOut =
      lacking?.noteRun({
        dag,
        nodeIds: decided.filter(run.owns),
        outputNodes,
        answered: new Set(run.record.resultNodeIds),
        computationUuid: run.record.computationUuid,
      }) ?? [];
    // a node left out ran, unless no computation holds it
    leftOut.forEach((nodeId) =>
      noteRan(
        nodeId,
        lacking!.held(nodeId) ? run.identities.get(nodeId) : undefined
      )
    );
    endRun(run, 'done', (state) => {
      leftOut.forEach((nodeId) => {
        delete state.valuesByNodeId[nodeId];
        delete state.resultsByNodeId[nodeId];
      });
    });
  };

  // Ends a run whose stream stopped, as it was cancelled or the backend failed the call
  const endStopped = async (run: StartedRun, e: unknown) => {
    // A node the run didn't reach, below one it gave new results, is stale: its identity
    // doesn't cover what its parents give it, so it must no longer count as run, and a save
    // computes it again
    const answered = new Set(run.record.resultNodeIds.filter(run.owns));
    unreachedBelow(run.request.dag, answered)
      .filter(run.owns)
      .forEach((nodeId) => noteRan(nodeId, undefined));
    if (run.controller.signal.aborted) {
      // the nodes that have no results yet keep their values, with no error
      endRun(run, 'cancelled');
      return;
    }
    console.error('Error computing DAG', e);
    const status = await statusOfRejection(e);
    run.record.errorMessage =
      status?.message || (e instanceof Error ? e.message : String(e));
    // the nodes that have no results yet keep their values, and fail with the run
    endRun(run, 'failed', (state) => {
      state.computeErrorMessage = computeErrorMessage();
    });
  };

  return { startRun, takeStreamItem, endRun, endDone, endStopped };
}
