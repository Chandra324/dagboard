// The home's settings: Settings → Home's start page, how many recent dagboards and bricks the
// sidebar lists, how it lists them with the favorites, and whether the samples show; and the
// dagboards' sort and view, which the home's own controls set. They're this
// browser's view of the home, as the sidebar's record of what was opened is, so they're in the app's
// localStorage, and ui-core's UserSettings don't change.
import { useSyncExternalStore } from 'react';

/** Where they're kept. */
export const HOME_KEY = 'microquant.home';

/**
 * What the home shows when the app opens there: the welcome, or the dagboards, all of them or the
 * recent ones. A workspace with no dagboard always shows the welcome.
 */
export type StartPage = 'welcome' | 'all' | 'recent';
export type DagboardSort = 'last-updated' | 'name' | 'favourite';
export type DagboardView = 'cards' | 'list';
/**
 * How the sidebar lists the favorites and the recent ones: mixed, in one group per kind,
 * the favorites first; one of them only, in the same groups; or Favorites above the recent groups.
 */
export type SidebarLists = 'mixed' | 'favorites' | 'recent' | 'separate';

export interface HomeSettings {
  startPage: StartPage;
  /** How many recent dagboards and bricks the sidebar lists: 0 hides them. */
  recentShown: 0 | 5 | 10;
  sidebarLists: SidebarLists;
  showSamples: boolean;
  sort: DagboardSort;
  view: DagboardView;
}

const HOME_DEFAULTS: HomeSettings = {
  startPage: 'all',
  recentShown: 5,
  sidebarLists: 'mixed',
  showSamples: true,
  sort: 'last-updated',
  view: 'cards',
};

/** What each setting can be. */
const CHOICES: { readonly [K in keyof HomeSettings]: readonly HomeSettings[K][] } = {
  startPage: ['welcome', 'all', 'recent'],
  recentShown: [0, 5, 10],
  sidebarLists: ['mixed', 'favorites', 'recent', 'separate'],
  showSamples: [true, false],
  sort: ['last-updated', 'name', 'favourite'],
  view: ['cards', 'list'],
};

/**
 * Settings kept by earlier releases, in today's terms: their Home start page showed the dagboards
 * the separate "Home shows" setting named, and the Last dagboard start page, which opened the
 * dagboard opened last in place of the home, is the welcome now.
 */
function upgrade(stored: Record<string, unknown>): Record<string, unknown> {
  if (stored.startPage === 'home') return { ...stored, startPage: stored.middle === 'recent' ? 'recent' : 'all' };
  if (stored.startPage === 'last') return { ...stored, startPage: 'welcome' };
  return stored;
}

/** The settings in `raw`, with the default for each one missing or not one of its choices. */
function parse(raw: string | null): HomeSettings {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? 'null');
  } catch {
    // Settings the app can't read are the defaults
  }
  const stored = upgrade((value ?? {}) as Record<string, unknown>);
  const settings: Record<string, unknown> = { ...HOME_DEFAULTS };
  for (const [key, choices] of Object.entries(CHOICES)) {
    if ((choices as readonly unknown[]).includes(stored[key])) {
      settings[key] = stored[key];
    }
  }
  return settings as unknown as HomeSettings;
}

function load(): string | null {
  try {
    return localStorage.getItem(HOME_KEY);
  } catch {
    // A browser that blocks the site's storage has the defaults
    return null;
  }
}

// The settings last read, so that each read of the same text gives the same object
let last: { raw: string | null; settings: HomeSettings } | undefined;

/** The settings, as this browser keeps them. */
export function readHomeSettings(): HomeSettings {
  const raw = load();
  if (last === undefined || last.raw !== raw) {
    last = { raw, settings: parse(raw) };
  }
  return last.settings;
}

const listeners = new Set<() => void>();

/** Changes some of the settings, and keeps the others. */
export function saveHomeSettings(change: Partial<HomeSettings>) {
  try {
    localStorage.setItem(HOME_KEY, JSON.stringify({ ...readHomeSettings(), ...change }));
  } catch {
    // A browser that blocks the site's storage keeps the defaults
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab's Settings
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** The settings, which render again when Settings here or in another tab changes them. */
export function useHomeSettings(): HomeSettings {
  return useSyncExternalStore(subscribe, readHomeSettings);
}
