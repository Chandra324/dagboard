import type { Draft } from 'immer';

import type { DagboardState } from '../utils/dagboard-state.ts';
import type { createRunEngine } from '../utils/run-engine.ts';

/** How a slice of the dagboard's store reads its state, and changes it as an immer draft */
export interface StoreAccess {
  get: () => DagboardState;
  set: (recipe: (state: Draft<DagboardState>) => void) => void;
}

/** The run engine of the store's dagboard, which the slices ask to compute and to forget runs */
export type RunEngine = ReturnType<typeof createRunEngine>;
