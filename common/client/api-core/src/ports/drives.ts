// The cloud drives the workspace can be kept in, and those a source can be read from.

/** A cloud drive, as @microquant/contracts/storage's DriveProvider, written out. */
export type CloudDriveId = 'google-drive' | 'onedrive' | 'dropbox';

/**
 * A cloud drive the workspace can be kept in, or the subscriber's dagboard.ai account,
 * as @microquant/contracts/storage's StorageDrive, written out.
 */
export type WorkspaceDriveId = CloudDriveId | 'dagboard';

/** A cloud drive, by its id, with its name as the app shows it. */
export interface WorkspaceDrive {
  id: WorkspaceDriveId;
  name: string;
}

/** A folder in the app's own folder in a cloud drive: Google Drive's "dagboard.ai", or OneDrive's or Dropbox's app folder, or the account's top folder. */
export interface WorkspaceDriveFolder {
  /** The drive's id for it. */
  id: string;
  name: string;
}

/**
 * A cloud drive a source can be read from, and whether it has a picker of its own, as Google
 * Drive's, whose `drive.file` lets the app see only the folders it made and those the user picks.
 */
export interface SourceDrive extends WorkspaceDrive {
  id: CloudDriveId;
  picker: boolean;
}
