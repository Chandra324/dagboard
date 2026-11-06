import type { DagboardState } from '../dagboard-state.ts';
import { globalLock, lockOnFn } from '../lock-queue.ts';
import type { RunEngineContext } from './engine-context.ts';

export type Waits = ReturnType<typeof createWaits>;

/**
 * What the engine waits for before a run takes its turn: the end of the dagboard's runs, which
 * may go on outside the lock, the lock that the app's dagboards share, and an idle dagboard.
 */
export function createWaits({ get, store, runsInProgress }: RunEngineContext) {
  // Resolves once `condition` holds of the store, at once or after a change
  const until = (condition: (state: DagboardState) => boolean) =>
    new Promise<void>((resolve) => {
      if (condition(get())) {
        resolve();
        return;
      }
      const unsubscribe = store.subscribe((state) => {
        if (condition(state)) {
          unsubscribe();
          resolve();
        }
      });
    });

  // Resolves once no run is in progress, as the first one may be, outside the lock
  const whenRunsEnd = () => until(() => runsInProgress.size === 0);

  // Whether a run goes on, or waits for the lock, in this dagboard or another
  const runsGoingOn = () => globalLock.busy() || runsInProgress.size > 0;

  /** Resolves once the dagboard is idle: see the store's `whenIdle` */
  const whenIdle = async () => {
    await lockOnFn(() => undefined);
    const idle = (state: DagboardState) =>
      !Object.values(state.nodeLoadingStates).includes('loading');
    if (!idle(get())) {
      await until(idle);
    }
  };

  return { whenRunsEnd, runsGoingOn, whenIdle };
}
