import type { UseNavigateResult } from '@tanstack/react-router';

import { getIsMobile } from '../../../../core/utils/getIsMobile.ts';
import { searchChange } from '../../../../core/utils/search-change.ts';
import type { DagboardState } from '../utils/dagboard-state.ts';
import { mergeResults, type ApplyResults } from '../utils/run-results.ts';
import { selectedSubdagIndex, targetOf } from '../utils/subdag-target.ts';
import type { RunEngine } from './slice-deps.ts';

/**
 * The nodes' values, results and run states, the dagboard's runs, and the actions that compute
 * it, which its run engine carries out
 */
export type RunsSlice = Pick<
  DagboardState,
  | 'valuesByNodeId'
  | 'resultsByNodeId'
  | 'nodeLoadingStates'
  | 'nodeRunStates'
  | 'nodeRunMs'
  | 'nodeRunAt'
  | 'run'
  | 'computeErrorMessage'
  | 'computeStatus'
  | 'snapshotShown'
  | 'resultsAt'
  | 'updateInputWidgetValue'
  | 'forceDagRecompute'
  | 'refreshOnTick'
  | 'computeFirstValues'
  | 'cancelRuns'
  | 'readNodes'
  | 'whenIdle'
>;

export interface RunsSliceDeps {
  engine: RunEngine;
  navigate: UseNavigateResult<'/dashboards/$dashboardOrgAndBucket/$dashboardId'>;
}

/** The runs' state, before any run, and the actions that start, cancel and wait for runs */
export function createRunsSlice({ engine, navigate }: RunsSliceDeps): RunsSlice {
  // An input change's results apply as a refresh's do. On a phone, a `_target` among a node's
  // results opens the sub-dagboard whose selector's brick gave that target in the run,
  // keeping the layout and a link's forcedTheme
  const applyInputResults: ApplyResults = (
    state,
    nodeId,
    converted,
    runResults
  ) => {
    mergeResults(state, nodeId, converted, runResults);
    const target = targetOf(converted.results.values);
    if (target && getIsMobile()) {
      const subdag = selectedSubdagIndex(
        state.dashboard.settings.subdagboardSelector,
        runResults,
        target
      );
      navigate(searchChange({ subdag: subdag.toString() }));
    }
  };

  return {
    valuesByNodeId: {},
    resultsByNodeId: {},
    nodeLoadingStates: {},
    nodeRunStates: {},
    nodeRunMs: {},
    nodeRunAt: {},
    run: null,
    computeErrorMessage: null,
    computeStatus: 'not-computed',
    snapshotShown: false,
    resultsAt: null,
    updateInputWidgetValue(widgetId, value) {
      engine.changeInput(widgetId, value, applyInputResults);
    },
    forceDagRecompute: engine.refresh,
    refreshOnTick: engine.refreshOnTick,
    computeFirstValues: engine.computeFirst,
    cancelRuns: engine.cancel,
    readNodes: engine.readNodes,
    whenIdle: engine.whenIdle,
  };
}
