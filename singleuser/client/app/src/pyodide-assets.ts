// Where the Pyodide host's assets are: <base>pyodide/, or pyodide/<h>/ in the release
// build (vite/pyodide-assets.ts), beside each earlier environment release's that the host keeps. The monoserver's worker gives its pool this URL, which Start
// names, and the window prestarts a host from the same one.

// Which Vite defines (vite.config.ts)
declare const __PYODIDE_PATH__: string;
declare const __PYODIDE_RELEASES__: Record<string, string>;

/** The URL of the Pyodide host's assets, ending in `/`, resolved against `from`, a URL on the app's origin. */
export const pyodideAssets = (from: string): string => new URL(`${import.meta.env.BASE_URL}${__PYODIDE_PATH__}`, from).href;

/**
 * The URL of `<base>pyodide/`, which holds each release's assets in the release build, resolved
 * against `from`: a host may start from any folder under it, as a workspace pinned to an earlier
 * release of the environment does.
 */
export const pyodideFolders = (from: string): string => new URL(`${import.meta.env.BASE_URL}pyodide/`, from).href;

/**
 * The URL of each environment release's assets the release build knows, by the release's name,
 * such as `py-2026.10`, resolved against `from`: the app's own, and the earlier ones the
 * host keeps. Empty outside the release build, where the monoserver knows only its own.
 */
export const pyodideReleases = (from: string): Record<string, string> =>
  Object.fromEntries(Object.entries(__PYODIDE_RELEASES__).map(([release, path]) => [release, new URL(`${import.meta.env.BASE_URL}${path}`, from).href]));
