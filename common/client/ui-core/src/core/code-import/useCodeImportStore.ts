import type { Backend } from '@microquant/api-core';
import { create } from 'zustand';

/** The icon of "Convert a notebook or code", in the main menu and above the dagboards' list. */
export const CONVERT_CODE_ICON = 'tabler:file-code';

/**
 * Whether a backend converts code: one with codeImport that either hands the result over as a
 * bundle, which needs bundles to import it, or saves it, which needs discard for its Discard.
 */
export const convertsCode = ({ bundles, codeImport }: Backend) =>
  codeImport !== undefined &&
  (bundles !== undefined || codeImport.discard !== undefined);

/**
 * Whether the backend converts code: the conversion's modal, which CombinedOverlays mounts only
 * for a backend that does (convertsCode), says so here when it mounts, so the main menu, which
 * may be rendered outside a BackendProvider, needs no backend, as with the bundles' export.
 */
export const useCodeImportStore = create<{ available: boolean }>(() => ({
  available: false,
}));
