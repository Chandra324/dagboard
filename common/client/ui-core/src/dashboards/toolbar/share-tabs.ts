// The Share dialog's tabs, and the one it opens on: the tab asked for, else the one opened last in
// the browser tab's session, else the first.
import type { ShareTab } from './share-dialog.ts';

/** Where the browser keeps the tab opened last, for its tab's session */
export const SHARE_TAB_KEY = 'share-dialog-tab';

// A frame whose storage is blocked keeps it for the page only
let pageTab: ShareTab | undefined;

const isShareTab = (tab: string | null): tab is ShareTab =>
  tab === 'edition' || tab === 'link' || tab === 'pdf';

function storedTab(): ShareTab | undefined {
  try {
    const tab = sessionStorage.getItem(SHARE_TAB_KEY);
    return isShareTab(tab) ? tab : undefined;
  } catch {
    return pageTab;
  }
}

/** Keeps `tab` as the one opened last, which the dialog opens on next time. */
export function storeTab(tab: string | null) {
  if (!isShareTab(tab)) return;
  try {
    sessionStorage.setItem(SHARE_TAB_KEY, tab);
  } catch {
    pageTab = tab;
  }
}

/**
 * The dialog's tabs, in their order: the edition's when it has one, Link where the storage can
 * say where the dagboard lives, then PDF.
 */
export function shareTabs(edition: boolean, linked: boolean): ShareTab[] {
  return [
    ...(edition ? ['edition' as const] : []),
    ...(linked ? ['link' as const] : []),
    'pdf',
  ];
}

/** The tab of `tabs` the dialog opens on: `asked`, else the one opened last, else the first. */
export function openingTab(
  tabs: ShareTab[],
  asked?: ShareTab
): ShareTab | undefined {
  const chosen = asked ?? storedTab();
  return chosen && tabs.includes(chosen) ? chosen : tabs[0];
}
