import { create } from 'zustand';

/** The Share dialog's tabs, with the edition's for an edition that has one */
export type ShareTab = 'edition' | 'link' | 'pdf';

/**
 * Whether the open dagboard's Share dialog shows, which the toolbar's Share opens, and the
 * right-click menu's Share… too, on its PDF tab, since studio has no toolbar. Its PDF tab
 * is the one way to a PDF and to the report. `tab` is the tab it opens on, else the one opened last.
 */
export const useShareDialogStore = create<{ opened: boolean; tab?: ShareTab }>(
  () => ({ opened: false })
);

export const openShareDialog = (tab?: ShareTab) =>
  useShareDialogStore.setState({ opened: true, tab });

export const closeShareDialog = () =>
  useShareDialogStore.setState({ opened: false, tab: undefined });
