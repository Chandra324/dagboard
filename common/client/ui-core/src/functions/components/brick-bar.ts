import { create } from 'zustand';

import type { DisabledButtonState } from '../utils/disabled-buttons-util.ts';

/**
 * What the open brick's page gives its top bar's buttons: Run, or Stop while it computes,
 * Save and Delete, each with why it's disabled, and Share where the edition shares a saved brick
 * with people, as the run section's own bar has them. A pinned git brick's page, whose code
 * never changes in place, has no Save.
 */
export interface BrickBarActions {
  /** The brick's name, which Delete asks about */
  name: string;
  run: DisabledButtonState;
  isComputing: boolean;
  onRun: () => void;
  onStop: () => void;
  /** Absent on a pinned git brick's page, which saves nothing */
  save?: DisabledButtonState;
  isSaving: boolean;
  onSave: () => void;
  remove: DisabledButtonState;
  isDeleting: boolean;
  onDelete: () => void;
  /** Opens the edition's share tab for the brick, where it has one and the brick is saved */
  onShare?: () => void;
}

/** The open brick's buttons, which its page sets while it's open. */
export const useBrickBarStore = create<{ actions?: BrickBarActions }>(
  () => ({})
);
