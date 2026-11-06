// Where the cloud drives' APIs answer, for the monoserver's worker, in a build that
// offers them (drives.ts): the fakes that the browser tests serve on the app's own origin, under
// fake-drives/<drive>/, at the paths of each drive's own API, until the app is registered with
// the real drives.
import type { DriveProvider } from '@microquant/contracts/storage';
import type { MonoserverOptions } from '@microquant/monoserver/worker';

// In the worker's bundle too
declare const __DRIVES__: 'fake' | null;

/** Where the fake drives are, under the app's base. */
export const FAKE_DRIVES = 'fake-drives/';

/** The fake drive's URL at `path`, under `base`, the app's base URL. */
export const fakeDriveUrl = (base: string, drive: DriveProvider, path: string): string => new URL(`${FAKE_DRIVES}${drive}/${path}`, base).href;

/** Where each fake drive's API answers under `base`, as the monoserver calls it. */
export function fakeDriveRoots(base: string): Required<Omit<NonNullable<MonoserverOptions['drives']>, 'account'>> {
  return {
    google: { api: fakeDriveUrl(base, 'google-drive', 'drive/v3'), upload: fakeDriveUrl(base, 'google-drive', 'upload/drive/v3') },
    graph: fakeDriveUrl(base, 'onedrive', 'v1.0/me/drive'),
    dropbox: { api: fakeDriveUrl(base, 'dropbox', '2'), content: fakeDriveUrl(base, 'dropbox', 'content/2') },
  };
}

/** The drives' APIs under `base`: none where the build offers none. */
export const driveRoots = (base: string): MonoserverOptions['drives'] => (__DRIVES__ === 'fake' ? fakeDriveRoots(base) : undefined);
