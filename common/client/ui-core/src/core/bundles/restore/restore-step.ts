// The steps of Restore from a backup, each with what it shows.
import type { BundleImport, BundlePreview } from '@microquant/api-core';

/** A bundle the user picked. */
export interface Picked {
  name: string;
  bytes: Uint8Array;
}

export type Step =
  | { step: 'pick' }
  | { step: 'reading'; name: string }
  | { step: 'refused'; name: string; message: string }
  | PreviewStep
  | { step: 'imported'; result: BundleImport };

/** The picked bundle's preview, from which the user imports it. */
export interface PreviewStep {
  step: 'preview';
  picked: Picked;
  preview: BundlePreview;
  importing?: boolean;
  /** Why the bundle was previewed again. */
  note?: string;
  /** The backend's message when the import failed. */
  failed?: string;
}

export const PICK: Step = { step: 'pick' };

/** Shows a step, unless the flow it belongs to has ended. */
export type ShowStep = (next: Step) => void;
