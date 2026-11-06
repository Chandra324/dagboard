// Sources from outside the app, read once into a bundle for an import.

import type { HostedRepo, SourceRead } from '@microquant/contracts/bundles';
import type { CloudDriveId, SourceDrive, WorkspaceDriveFolder } from './drives.ts';

/**
 * Sources from outside the app that the user adds, or opens from a link: a public repo on
 * GitHub or GitLab, a folder on the device or a folder in a cloud drive, never a .zip,
 * each read into a bundle of what the app reads of it (SourceRead), which Bundles previews
 * untrusted and imports once the user trusts it.
 * Only the single-user edition has them, since the multi-user one shares on its servers.
 */
export interface Sources {
  /**
   * The repo at `ref`, a branch, tag or commit, or its default branch. Rejects with NOT_FOUND for
   * a repo that isn't there or isn't public, or a ref it hasn't, RESOURCE_EXHAUSTED once the host
   * takes no more requests without an account, or for a repo too large, and UNAVAILABLE when the
   * host can't be reached. `since`, the commit the user trusted, adds the commit messages since,
   * for an update.
   */
  readRepo(repo: HostedRepo, ref?: string, since?: string): Promise<SourceRead>;
  /**
   * Asks the user for a folder, and reads it, or resolves with undefined once they close the
   * picker. Only where the browser has a folder picker, as Chromium on desktop does.
   */
  pickFolder?(): Promise<SourceRead | undefined>;
  /**
   * The cloud drives a source can be read from, where the app offers any, with readDrive.
   * The user signs in to each with WorkspaceStorage's signInDrive, whose driveFolders lists the
   * folders in the app's own folder there.
   */
  drives?: readonly SourceDrive[];
  /**
   * The folder in the drive with the drive's id `id`, read. Rejects with UNAUTHENTICATED until the
   * user signs in to the drive, NOT_FOUND for a folder that isn't there or the app can't see, as
   * Google Drive hides one until the user picks it (pickDrive), and FAILED_PRECONDITION for an item
   * that isn't a folder.
   */
  readDrive?(drive: CloudDriveId, id: string): Promise<SourceRead>;
  /**
   * For a drive with its own picker: opens it, which only a click may, at the item `item` when a
   * link names one, and resolves with the folder the user picked, which the app may read from then
   * on, or undefined once they close it. Rejects with a Response where the browser blocked it.
   */
  pickDrive?(drive: CloudDriveId, item?: string): Promise<WorkspaceDriveFolder | undefined>;
}
