// The sidebar's rail: its collapse button turns it into a column of icons, which is the
// left drawer's rail and the device remembers. A dagboard's page and a brick's open with the
// rail, so the dagboard keeps its width, and the device remembers it for them apart from the other
// pages.
import { useMatches } from '@tanstack/react-router';

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** Whether the page's sidebar is the rail until the user expands it: a dagboard's and a brick's. */
    rail?: boolean;
  }
}

/** The sidebar's width, in pixels, until the user resizes it. */
export const SIDEBAR_WIDTH = 272;
/** The rail's. */
export const RAIL_WIDTH = 68;
/** The left drawer's memory for a dagboard's and a brick's pages, apart from the home's, the list's and the samples'. */
export const DAGBOARD_MEMORY = 'dagboards';

/** Whether this page opens with the rail: a dagboard's and a brick's. */
export function useRailFirst(): boolean {
  return useMatches({ select: (matches) => matches.some((match) => match.staticData?.rail === true) });
}
