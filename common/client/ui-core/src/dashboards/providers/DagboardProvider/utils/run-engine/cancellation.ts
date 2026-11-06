import type { RunEngineContext } from './engine-context.ts';

export type Cancellation = ReturnType<typeof createCancellation>;

/**
 * The cancel of the dagboard's runs. A run in progress stops, and the runs and reads that wait
 * for their turn check, as it comes, whether a cancel came after they were asked for.
 */
export function createCancellation({ runsInProgress }: RunEngineContext) {
  // How many times the runs were cancelled: a run queued before a cancel doesn't compute
  let cancelCount = 0;

  // A check of whether the dagboard's runs were cancelled since it was made
  const watchCancels = () => {
    const before = cancelCount;
    return () => cancelCount !== before;
  };

  /** Cancels the dagboard's runs in progress: see the store's `cancelRuns` */
  const cancel = () => {
    cancelCount++;
    runsInProgress.forEach(({ controller }) => controller.abort());
  };

  return { watchCancels, cancel };
}
