import { refreshMilliseconds } from '@microquant/model/dashboards/utils/refresh-interval';
import { useEffect } from 'react';

import type { DagboardState } from '../utils/dagboard-state.ts';

/**
 * Refreshes the dagboard at its automatic refresh's interval, in view mode only: the timer that
 * this effect keeps in step with the setting and the mode.
 */
export function useAutomaticRefresh(
  automaticRefreshTimeout: DagboardState['dashboard']['settings']['automaticRefreshTimeout'],
  refreshOnTick: DagboardState['refreshOnTick'],
  isViewMode: boolean
) {
  useEffect(() => {
    // A longer interval than setInterval can wait, saved before, would refresh nonstop
    const refreshMs = refreshMilliseconds(automaticRefreshTimeout);
    if (!isViewMode || refreshMs <= 0) {
      return;
    }
    const interval = setInterval(() => {
      refreshOnTick();
    }, refreshMs);
    return () => clearInterval(interval);
  }, [automaticRefreshTimeout, refreshOnTick, isViewMode]);
}
