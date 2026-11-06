import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import { useEffect } from 'react';

import type { DagboardStore } from './dagboard-store.ts';

/**
 * Computes the nodes' first values as the store is made, and cancels the dagboard's runs when it
 * closes or another dagboard replaces it, so that no run outlives its page.
 */
export function useFirstCompute(
  store: DagboardStore,
  initDashboard: DagboardJson,
  snapshot: DagResultsJson | null | undefined
) {
  useEffect(() => {
    store
      .getState()
      .computeFirstValues(
        initDashboard.dag!,
        initDashboard.defaultValues || {},
        snapshot
      );
    return () => store.getState().cancelRuns();
  }, [store, initDashboard, snapshot]);
}
