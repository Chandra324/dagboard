// Where a release takes Pyodide's own files from: its core, standard library and packages.
// The build reads it from its environment, PYODIDE_SOURCE:
// - `self`, the default, as for the tests, the browser tests and a test deployment: from the app's
//   own assets, as before;
// - `cdn`, for production: from jsDelivr's copy of the pinned release (CDN_URL), never `latest`,
//   checked against the hashes the release pins. The lock and the app's own wheels stay on the
//   app's host. PYODIDE_FALLBACK_URL can name a second folder with the same files, such as the
//   app's own host or a bucket, which the app tries when jsDelivr fails, with the same checks. It's
//   off and empty by default.
// The app's network policy allows cdn.jsdelivr.net for these files only, so the CSP's
// connect-src names jsDelivr's folder of the pinned release, not the host.
import { CDN_URL } from '@microquant/pyodide-host/cdn';

/** Pyodide's folders outside the app, in a `cdn` release: jsDelivr's, and a fallback. */
export interface PyodideCdn {
  /** Ending in `/`. */
  url: string;
  /** A second folder with the same files, ending in `/`. Default: none. */
  fallback?: string;
}

/** A folder's URL, ending in /, with no query or fragment. */
const FOLDER = /^https:\/\/[^\s?#]+\/$/;

/** The folders that `env` names, checked: none for `self`. An empty value is unset. */
export function pyodideCdn(env: Readonly<Record<string, string | undefined>> = process.env): PyodideCdn | undefined {
  const source = env.PYODIDE_SOURCE?.trim() || 'self';
  const fallback = env.PYODIDE_FALLBACK_URL?.trim() || undefined;
  if (source !== 'self' && source !== 'cdn') {
    throw new Error(`PYODIDE_SOURCE must be cdn or self: ${source}`);
  }
  if (fallback !== undefined && (source !== 'cdn' || !FOLDER.test(fallback) || !URL.canParse(fallback))) {
    throw new Error(`PYODIDE_FALLBACK_URL must be a folder's https URL, ending in /, with PYODIDE_SOURCE=cdn: ${fallback}`);
  }
  return source === 'cdn' ? { url: CDN_URL, ...(fallback !== undefined && { fallback }) } : undefined;
}

/** The sources the page's connect-src adds for `cdn`: its folders. */
export const pyodideOrigins = (cdn?: PyodideCdn): string[] => (cdn === undefined ? [] : [cdn.url, ...(cdn.fallback === undefined ? [] : [cdn.fallback])]);
