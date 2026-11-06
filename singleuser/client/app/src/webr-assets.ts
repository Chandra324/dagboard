// Where the webR host's assets are: <base>webr/, or webr/<h>/ in the release build
// (vite/webr-assets.ts), beside each earlier environment release's that the host keeps. The
// monoserver's worker gives its R pool this URL, or the folder of the release the workspace pins,
// which Start names, and the window fetches the files for the hosts' frame from it.

// Which Vite defines (vite.config.ts)
declare const __WEBR_PATH__: string;
declare const __WEBR_RELEASES__: Record<string, string>;

/** The URL of the webR host's assets, ending in `/`, resolved against `from`, a URL on the app's origin. */
export const webrAssets = (from: string): string => new URL(`${import.meta.env.BASE_URL}${__WEBR_PATH__}`, from).href;

/**
 * The URL of `<base>webr/`, which holds each release's webR assets in the release build, resolved
 * against `from`: a host may start from any folder under it, as a workspace pinned to an earlier
 * environment release does.
 */
export const webrFolders = (from: string): string => new URL(`${import.meta.env.BASE_URL}webr/`, from).href;

/**
 * The URL of each environment release's webR assets the release build knows, by the release's
 * name, such as `py-2026.10`, resolved against `from`: the app's own, and the earlier ones
 * the host keeps. Empty outside the release build, where the monoserver knows only its own.
 */
export const webrReleases = (from: string): Record<string, string> =>
  Object.fromEntries(Object.entries(__WEBR_RELEASES__).map(([release, path]) => [release, new URL(`${import.meta.env.BASE_URL}${path}`, from).href]));
