import { useMemo, useSyncExternalStore } from 'react';
import type { AnyRouter } from '@tanstack/react-router';

export type ForcedTheme = 'light' | 'dark' | undefined;

/** The theme a page's `forcedTheme` search parameter names, if it names one. */
const forcedThemeOf = (value: unknown): ForcedTheme =>
  value === 'light' || value === 'dark' ? value : undefined;

/**
 * The theme the page's `forcedTheme` search parameter forces, if any, as `router` loads each page.
 * It shows as soon as the router commits the page. The router commits in a React transition, which a
 * state update made then would join, and React would show it only after the page's own renders, once
 * a report had printed in the screen's theme. A change to a store that useSyncExternalStore
 * reads renders at once.
 */
export const useForcedTheme = (router: AnyRouter): ForcedTheme => {
  // cannot use tanstack's 'useSearch' because this component (ThemeProvider) should exist before the tanstack router is configured via RouteProvider
  // so we manually subscribe the the router's 'onLoad' event to update the forcedTheme
  const store = useMemo(() => {
    let forcedTheme = forcedThemeOf(
      new URLSearchParams(window.location.search).get('forcedTheme')
    );
    return {
      get: () => forcedTheme,
      subscribe: (changed: () => void) =>
        router.subscribe('onLoad', ({ toLocation }) => {
          const search: { forcedTheme?: unknown } = toLocation.search;
          forcedTheme = forcedThemeOf(search.forcedTheme);
          changed();
        }),
    };
  }, [router]);

  return useSyncExternalStore(store.subscribe, store.get);
};
