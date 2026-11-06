// A bundle from outside the app, held in memory while the user looks at it: its preview
// shows its dagboards, and the trust dialog its files, until the user trusts it, which imports it,
// or discards it. Nothing of it is in the workspace until then, so a reload forgets it. Where the
// backend can, the bundle opens in a sandbox as it's held, a workspace of its own whose
// dagboards compute apart from the user's, and the preview runs it there: until the sandbox is
// open, and where it can't open, the preview runs nothing. It's a source the user added or opened
// from a link, a repo or a folder, held as the bundle it was read into: a .zip from
// elsewhere isn't opened.
import type {
  BundleOrigin,
  BundlePreview,
  Bundles,
  Sandbox,
  UntrustedBundle,
} from '@microquant/api-core';
import { create } from 'zustand';

import { rejectionMessage } from '../../backend/errors.ts';

/** A source from outside, as the backend read it. */
export interface OutsideBundle {
  /** The source's name (originName). */
  name: string;
  /** Where it came from, which the import records as the dagboards' source. */
  origin: BundleOrigin;
  /** The source's data files left out, by path, since they'd pass the limit the app reads. */
  skipped?: string[];
  bytes: Uint8Array;
  preview: BundlePreview;
  /** What its untrusted import answered the preview shows. */
  untrusted: UntrustedBundle;
  /**
   * The dagboard a link named that the source doesn't have, such as one renamed since the link
   * was shared, or one in another folder than the one the user chose: the preview then shows
   * another, and says so. None when the link named none, or one the source has.
   */
  missing?: string;
}

/** The sandbox the bundle runs in: none, opening, open with its ports, or why it couldn't open. */
export type SandboxState =
  | { state: 'none' }
  | { state: 'opening' }
  | { state: 'open'; sandbox: Sandbox }
  | { state: 'failed'; message: string };

interface UntrustedState {
  bundle: OutsideBundle | null;
  sandbox: SandboxState;
  /** Whether its trust dialog is open, and the dagboard to open once it's trusted, if any. */
  review: { dagboard?: string } | null;
  /**
   * Holds a bundle, in place of the one before, whose sandbox closes, and opens it in a sandbox of
   * its own with `bundles`, when it's given.
   */
  hold(bundle: OutsideBundle, bundles?: Pick<Bundles, 'openSandbox'>): void;
  /** Opens the trust dialog. */
  openReview(dagboard?: string): void;
  closeReview(): void;
  /** Forgets the bundle, and closes its sandbox. */
  discard(): void;
}

const NONE: SandboxState = { state: 'none' };

export const useUntrustedStore = create<UntrustedState>()((set, get) => {
  // Closes the sandbox the store has, and forgets it
  const closeSandbox = () => {
    const { sandbox } = get();
    if (sandbox.state === 'open') {
      sandbox.sandbox.close().catch((e: unknown) => {
        console.error('Error closing the sandbox of a bundle from outside', e);
      });
    }
  };

  return {
    bundle: null,
    sandbox: NONE,
    review: null,
    hold: (bundle, bundles) => {
      closeSandbox();
      set({
        bundle,
        sandbox: bundles ? { state: 'opening' } : NONE,
        review: null,
      });
      if (!bundles) return;
      // The bundle may be discarded, or another held, while its sandbox opens
      const held = () => get().bundle === bundle;
      bundles.openSandbox(bundle.bytes).then(
        (sandbox) => {
          if (held()) {
            set({ sandbox: { state: 'open', sandbox } });
          } else {
            void sandbox.close().catch(() => undefined);
          }
        },
        async (error: unknown) => {
          const message = await rejectionMessage(error);
          if (held()) set({ sandbox: { state: 'failed', message } });
        }
      );
    },
    openReview: (dagboard) => set({ review: { dagboard } }),
    closeReview: () => set({ review: null }),
    discard: () => {
      closeSandbox();
      set({ bundle: null, sandbox: NONE, review: null });
    },
  };
});
