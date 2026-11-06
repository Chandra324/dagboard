import { create } from 'zustand';

import type { FirstAppStepId } from './first-app.ts';

/**
 * Where the first-app tutorial is: `offered` while its offer shows, `running` through its
 * steps, `done` while its end shows, and else `idle`.
 */
type FirstAppStatus = 'idle' | 'offered' | 'running' | 'done';

interface FirstAppTutorialState {
  status: FirstAppStatus;
  /**
   * The dagboard it's on, by its org, bucket and id: the new one it started on, then the one that
   * one is saved as, which it follows to.
   */
  dagboard: string | undefined;
  skipped: FirstAppStepId[];
  /** The step the user went back to, by its index */
  back: number | undefined;
  /**
   * What the try step waits to change, as it shows: the dagboard's inputs, by their values, and
   * its run, after which one computes them
   */
  tryFrom: { inputs: string; run: number } | undefined;
  tried: boolean;
  /** Learn more's "Tutorial: build your first app", which starts it on the next new dagboard */
  asked: boolean;
  /** Whether this tab offered it, which it doesn't again before the save that marks it seen */
  offered: boolean;
  /** Whether it shows on the page, its dagboard's, while the first-use tips wait */
  shows: boolean;
  setShows: (shows: boolean) => void;
  /** Offers it on the new dagboard, or starts it there at once, as asked from Learn more */
  offer: (dagboard: string) => void;
  start: () => void;
  /** Not now, End tutorial, or the end's Close */
  end: () => void;
  finish: () => void;
  skip: (step: FirstAppStepId) => void;
  goBack: (to: number) => void;
  /** Next on a step gone back to: the one after it, or the steps left */
  goNext: (from: number, next: number) => void;
  waitForTry: (inputs: string, run: number) => void;
  setTried: () => void;
  /** The dagboard `from` was saved as `to`, which the tutorial follows to if it was on `from` */
  saved: (from: string, to: string) => void;
  ask: () => void;
}

const STARTED = {
  skipped: [],
  back: undefined,
  tryFrom: undefined,
  tried: false,
};

export const useFirstAppStore = create<FirstAppTutorialState>((set) => ({
  status: 'idle',
  dagboard: undefined,
  ...STARTED,
  asked: false,
  offered: false,
  shows: false,
  setShows: (shows) => set({ shows }),
  offer: (dagboard) =>
    set(({ asked }) => ({
      ...STARTED,
      status: asked ? 'running' : 'offered',
      dagboard,
      asked: false,
      offered: true,
    })),
  start: () => set({ status: 'running' }),
  end: () => set({ status: 'idle', dagboard: undefined }),
  finish: () => set({ status: 'done' }),
  skip: (step) =>
    set(({ skipped }) => ({ skipped: [...skipped, step], back: undefined })),
  goBack: (back) => set({ back }),
  goNext: (from, next) => set({ back: from + 1 < next ? from + 1 : undefined }),
  waitForTry: (inputs, run) => set({ tryFrom: { inputs, run } }),
  setTried: () => set({ tried: true }),
  saved: (from, to) =>
    set(({ dagboard }) => (dagboard === from ? { dagboard: to } : {})),
  ask: () => set({ status: 'idle', dagboard: undefined, asked: true }),
}));

/** The key of a dagboard that the tutorial follows */
export const dagboardKey = (org: string, bucket: string, id: string) =>
  `${org}/${bucket}/${id}`;

/** Whether the tutorial shows on the page, while the first-use tips and the first brick's callout wait */
export const useFirstAppShows = (): boolean => useFirstAppStore((s) => s.shows);
