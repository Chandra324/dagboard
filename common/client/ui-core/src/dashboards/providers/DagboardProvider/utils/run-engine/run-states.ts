import { castDraft, type Draft } from 'immer';

import type { DagboardRun, DagboardState } from '../dagboard-state.ts';
import { finishedCounts, latestRun, loadingStateOf } from '../run-results.ts';
import type { RunOutcome } from '../runProgress.ts';
import type { RunEngineContext, StartedRun } from './engine-context.ts';

export type RunStates = ReturnType<typeof createRunStates>;

/**
 * What the dagboard shows of its runs: the run in progress or just ended, with its counts, and
 * each node's run state and its widget's loader.
 */
export function createRunStates({ runsInProgress }: RunEngineContext) {
  // The dagboard shows its latest run in progress, or else the run that just ended
  const showRun = (state: Draft<DagboardState>, ended: DagboardRun) => {
    const records = [...runsInProgress.values()].map(({ record }) => record);
    const run = latestRun(records) || ended;
    // the store freezes what it holds, and the run's own record keeps changing
    state.run = castDraft({
      ...run,
      resultNodeIds: [...run.resultNodeIds],
    });
  };

  // Shows the state of each node the run owns, with its widget's loader, and the run's counts
  const showStates = (
    state: Draft<DagboardState>,
    run: StartedRun,
    outcome?: RunOutcome
  ) => {
    const states = run.progress.states(outcome);
    Object.entries(states).forEach(([nodeIdStr, nodeState]) => {
      const nodeId = parseInt(nodeIdStr);
      if (!run.owns(nodeId)) {
        return;
      }
      state.nodeRunStates[nodeId] = nodeState;
      state.nodeLoadingStates[nodeId] = loadingStateOf(
        nodeState,
        run.request.withLoaders && !run.quiet.has(nodeId)
      );
    });
    Object.assign(run.record, finishedCounts(Object.values(states)));
    showRun(state, run.record);
  };

  return { showRun, showStates };
}
