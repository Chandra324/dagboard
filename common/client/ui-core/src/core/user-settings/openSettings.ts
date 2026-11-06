import useOverlayStore from '../hooks/useOverlayStore.ts';

/** The ids of the Settings dialog's own sections, which follow the edition's. */
export type SharedSettingsSection =
  'storage' | 'sources' | 'environments' | 'appearance' | 'widgets';

/**
 * The sections' earlier ids, which links such as the docs' still name: Your data, then Data, is
 * Storage now.
 */
const MOVED: Record<string, SharedSettingsSection> = {
  'your-data': 'storage',
  data: 'storage',
};

/** The id of the section that an id names, an earlier one included. */
export const settingsSection = (id: string): string => MOVED[id] ?? id;

/** The id of the element of a section's part, which the dialog scrolls to. */
export const settingsPartId = (part: string) => `settings-part-${part}`;

/**
 * Opens the Settings dialog at the section with this id, an edition's or a shared one, or at its
 * first: on a phone, at the list. An earlier id opens the section it moved to.
 */
export function openSettings(section?: string) {
  useOverlayStore
    .getState()
    .setActiveOverlay({ type: 'settings', ...(section && { section }) });
}

/** The address's parameter that opens Settings at a section, such as `?settings=account`. */
const SETTINGS_PARAM = 'settings';

/**
 * The app's `path`, such as `/about?x=1#top`, with the parameter that opens Settings at `section`
 * once the app loads there: for a page that leaves the app and comes back, such as a sign-in.
 */
export function pathOpeningSettings(path: string, section: string): string {
  const url = new URL(path, 'https://app.invalid');
  url.searchParams.set(SETTINGS_PARAM, section);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Opens the Settings dialog at the section that the address's `?settings=<id>` names, as a link
 * such as the site's Your data page's does, and takes the parameter out of the address, so
 * a reload or a copied address doesn't open it again. An unknown or empty id opens the first
 * section. Returns whether the address had the parameter.
 */
export function openSettingsFromAddress(
  { location, history }: Pick<Window, 'location' | 'history'> = window
): boolean {
  const url = new URL(location.href);
  if (!url.searchParams.has(SETTINGS_PARAM)) {
    return false;
  }
  const section = url.searchParams.get(SETTINGS_PARAM)!;
  url.searchParams.delete(SETTINGS_PARAM);
  history.replaceState(
    history.state,
    '',
    `${url.pathname}${url.search}${url.hash}`
  );
  openSettings(section);
  return true;
}
