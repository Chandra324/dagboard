// The cloud drives this build offers, as APP_DRIVES names them (vite/drives.ts): none,
// until the app is registered with each drive, or the fakes that the browser tests serve on the
// app's own origin, under fake-drives/<drive>/, each drive's sign-in at authorize and token, Google
// Drive's Picker at picker, and its API as the monoserver's worker calls it (drive-apis.ts). The
// window keeps the user's sign-in to each, and gives the monoserver the token it calls the drive
// with. Google's and Microsoft's sign-ins take the dagboard.ai session's email as a hint, to
// preselect that account; Dropbox's takes none.
import type { DriveSignInConfig, WorkerBackendOptions } from '@microquant/backend-worker';
import { DRIVE_SIGN_IN_PAGE, type DriveProvider } from '@microquant/contracts/storage';
import { fakeDriveUrl } from './drive-apis.ts';

/** Each fake drive's sign-in under `base`, with the scopes and parameters of the drive's own. */
export function fakeDriveSignIns(base: string): Record<DriveProvider, DriveSignInConfig> {
  return {
    'google-drive': {
      clientId: 'fake-google-drive', authorize: fakeDriveUrl(base, 'google-drive', 'authorize'), scope: 'https://www.googleapis.com/auth/drive.file',
      params: { include_granted_scopes: 'true' }, hint: 'login_hint', picker: fakeDriveUrl(base, 'google-drive', 'picker'),
    },
    onedrive: {
      clientId: 'fake-onedrive', authorize: fakeDriveUrl(base, 'onedrive', 'authorize'), token: fakeDriveUrl(base, 'onedrive', 'token'),
      scope: 'Files.ReadWrite.AppFolder offline_access', hint: 'login_hint',
    },
    dropbox: {
      clientId: 'fake-dropbox', authorize: fakeDriveUrl(base, 'dropbox', 'authorize'), token: fakeDriveUrl(base, 'dropbox', 'token'),
      scope: 'files.metadata.read files.content.read files.content.write', params: { token_access_type: 'offline' },
    },
  };
}

/**
 * The drives' sign-ins and the app's sign-in page, for the window, under `base`, with the
 * dagboard.ai session's email where the build offers sign-in: none where the build offers no drive.
 */
export const driveSignIns = (base: string, account?: () => Promise<string | undefined>): WorkerBackendOptions['drives'] =>
  __DRIVES__ === 'fake' ? { drives: fakeDriveSignIns(base), redirect: new URL(DRIVE_SIGN_IN_PAGE, base).href, ...(account && { account }) } : undefined;
