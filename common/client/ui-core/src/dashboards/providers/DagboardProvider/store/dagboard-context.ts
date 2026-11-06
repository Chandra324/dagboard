import { createContext, useContext } from 'react';
import { useStoreWithEqualityFn } from 'zustand/traditional';

import { hotModuleReplacementWrapper } from '../../../../core/utils/hotModuleReplacementWrapper.ts';
import type { DagboardState } from '../utils/dagboard-state.ts';
import type { DagboardStore } from './dagboard-store.ts';

/** The store of the dagboard that the components within its provider show */
export const DagboardContext = hotModuleReplacementWrapper(
  '__DAGBOARD_CONTEXT__',
  createContext<DagboardStore | null>(null)
);

/**
 * Reads the dagboard's state as it is when called, for a handler that needs it only when it runs,
 * so that its component doesn't render again on every change, as each brick's results are.
 */
export function useDagboardState(): () => DagboardState {
  const store = useContext(DagboardContext);
  if (!store) {
    throw new Error('Dagboard components must be within DagboardProvider');
  }
  return store.getState;
}

/**
 * Helps to retrieve values from the dagboard state.
 *
 * @usage Do NOT use this hook and return multiple values unless you are using an equality function because this will cause unnecessary rerenders.
 * for example, do NOT do this: `const [tabs, createTab] = useDagboardContext((s) => [s.tabs, s.createTab])`
 *
 * @param selector a function to be applied to the dagboard state and returned as a value
 * @param equalityFn an optional equality function to check if the value has changed
 * @returns the value of the selector applied to the dagboard state
 */
export function useDagboardContext<T>(
  selector: (state: DagboardState) => T,
  equalityFn?: (left: T, right: T) => boolean
): T {
  const store = useContext(DagboardContext);
  if (!store) {
    throw new Error('Dagboard components must be within DagboardProvider');
  }
  return useStoreWithEqualityFn(store, selector, equalityFn);
}
