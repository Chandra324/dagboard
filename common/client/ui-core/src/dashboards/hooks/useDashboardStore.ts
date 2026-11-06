import { create } from 'zustand';

interface DashboardStoreHook {
  /** Why each out-of-sync function node is, by node id, as people read it. */
  functionErrors: { [key: string]: string };
  /** The nodes of those whose brick is missing, rather than changed. */
  missingFunctions: { [key: string]: true };
  setFunctionErrors: (
    functionErrors: { [key: string]: string },
    missingFunctions?: { [key: string]: true }
  ) => void;
}

const useDashboardStore = create<DashboardStoreHook>((set) => ({
  functionErrors: {},
  missingFunctions: {},
  setFunctionErrors: (functionErrors, missingFunctions = {}) =>
    set(() => ({ functionErrors, missingFunctions })),
}));

export default useDashboardStore;
