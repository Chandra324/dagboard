// Sources from outside the app: a repo on GitHub or GitLab, a folder on the device or a
// folder in a cloud drive, which the monoserver reads into a bundle
// (singleuser.Bundles/ReadSource) for Bundles' untrusted preview and import. Only a window can show
// the folder picker, so where it has one the window picks the folder, to read only, and hands its
// handle to the monoserver, which reads it. A drive's folder is read by the drive's id for it, with
// the token the window gave the monoserver, and a drive with a picker of its own, as Google
// Drive's, lets the app read a folder once the user picks it there (drive-sign-in.ts).

import type { Sources } from '@microquant/api-core';
import { READ_SOURCE, type SourceRead, type SourceRequest } from '@microquant/contracts/bundles';
import { DRIVE_NAMES } from '@microquant/contracts/storage';
import type { WindowDriveSignIn } from './drive-sign-in.ts';
import type { Gateway } from './gateway.ts';
import type { FolderPicker } from './workspace-storage.ts';

// The picker remembers the last folder chosen under this id, apart from the workspace's
const PICKER_ID = 'microquant-source';

/** The sources, over the monoserver's ReadSource, with a folder `picker` gives, when there's one, and the folders in `drives`, where the app offers any. */
export function windowSources(gateway: Gateway, picker: FolderPicker | null, drives?: WindowDriveSignIn): Sources {
  const read = (request: SourceRequest) => gateway.call<SourceRead>(READ_SOURCE, request);
  return {
    readRepo: (repo, ref, since) => read({ kind: 'git', repo, ...(ref !== undefined && { ref }), ...(since !== undefined && { since }) }),
    ...(picker !== null && {
      pickFolder: async () => {
        let folder: unknown;
        try {
          folder = await picker({ id: PICKER_ID, mode: 'read' });
        } catch (err) {
          // The user closed the picker
          if (err instanceof Error && err.name === 'AbortError') {
            return undefined;
          }
          throw err;
        }
        return read({ kind: 'folder', folder });
      },
    }),
    ...(drives !== undefined && drives.drives.length > 0 && {
      drives: drives.drives.map((id) => ({ id, name: DRIVE_NAMES[id], picker: drives.picks(id) })),
      readDrive: (drive, id) => read({ kind: 'drive', drive, id }),
      pickDrive: (drive, item) => drives.pick(drive, item),
    }),
  };
}
