// Where the app's own files are. On dagboard.ai, the page and its files share an
// origin. In an AI client's frame, the page is the client's, at its sandbox origin, and the files
// stay on dagboard.ai, which the UI resource's CSP lets the frame load: so the app finds its
// files from its modules' own URLs rather than the page's, and starts its workers and frames as
// that page allows (foreign-page.ts). In tests, whose modules are files, the page's origin is the
// app's.

const here = new URL(import.meta.url);

/** Whether the page isn't on the origin of the app's files, as in an AI client's frame. */
export const FOREIGN_PAGE = (here.protocol === 'https:' || here.protocol === 'http:') && here.origin !== globalThis.location?.origin;

/**
 * The app's base, under which its files are: Vite's BASE_URL, a path on the page's origin, or on a
 * foreign page that path as a URL on the files' origin.
 */
export const APP_BASE = FOREIGN_PAGE ? new URL(import.meta.env.BASE_URL, here).href : import.meta.env.BASE_URL;

/** The app's base as a URL, which the app's files' URLs resolve against: on the modules' origin where there's no page, as in tests. */
export const appBaseUrl = (): string => new URL(APP_BASE, globalThis.location?.href ?? here).href;
