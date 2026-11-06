import { useEffect } from 'react';
import { create } from 'zustand';

import type { TipSetId } from './tip-set-ids.ts';

interface TipsState {
  /** How many of the page's parts hold each set's trigger now. */
  requests: Partial<Record<TipSetId, number>>;
  /**
   * The sets this tab has shown, which don't show again even before the save that marks them seen
   * comes back.
   */
  shown: TipSetId[];
  /** "Explain this dagboard" for the dagboard open now, which its page gives. */
  explainDagboard: (() => void) | undefined;
  request: (set: TipSetId) => void;
  release: (set: TipSetId) => void;
  markShown: (set: TipSetId) => void;
  /** "Show tips again"'s part in this tab, once saved: the sets it showed show again too. */
  resetShown: () => void;
  setExplainDagboard: (explain: (() => void) | undefined) => void;
}

export const useTipsStore = create<TipsState>((set) => ({
  requests: {},
  shown: [],
  explainDagboard: undefined,
  request: (tipSet) =>
    set(({ requests }) => ({
      requests: { ...requests, [tipSet]: (requests[tipSet] ?? 0) + 1 },
    })),
  release: (tipSet) =>
    set(({ requests }) => ({
      requests: {
        ...requests,
        [tipSet]: Math.max((requests[tipSet] ?? 0) - 1, 0),
      },
    })),
  markShown: (tipSet) =>
    set(({ shown }) =>
      shown.includes(tipSet) ? {} : { shown: [...shown, tipSet] }
    ),
  resetShown: () => set({ shown: [] }),
  setExplainDagboard: (explainDagboard) => set({ explainDagboard }),
}));

/** Holds `set`'s trigger while `when` is true and the caller is mounted. */
export function useTipSetTrigger(set: TipSetId, when = true) {
  const request = useTipsStore((state) => state.request);
  const release = useTipsStore((state) => state.release);
  useEffect(() => {
    if (!when) return;
    request(set);
    return () => release(set);
  }, [set, when, request, release]);
}
