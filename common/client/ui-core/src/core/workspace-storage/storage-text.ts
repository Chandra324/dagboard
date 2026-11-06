// The sentences Storage's rows and Share via git's places say about where the workspace is kept,
// and about the space the site uses.
import type {
  WorkspaceDrive,
  WorkspaceFolder,
  WorkspaceStorageStatus,
} from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { ACCOUNT, APP_FOLDER, driveOf } from './DriveFolders.tsx';
import { formatBytes } from './format-bytes.ts';
import { hostName, isServer } from './RepoChooser.tsx';

/** A drive's name as a sentence lists it: "your dagboard.ai account" for the account. */
export const driveName = ({ id, name }: WorkspaceDrive) =>
  id === ACCOUNT ? t('your dagboard.ai account') : name;

/** The folder, the drive's folder or the repo the workspace is kept in, by name, and a repo on a git server by its URL. */
export const folderLine = ({ name, drive, repo }: WorkspaceFolder) =>
  repo
    ? t('{repo}, branch {branch}', {
        repo: isServer(repo.host) ? `${repo.host}/${repo.path}` : repo.path,
        branch: repo.branch,
      })
    : drive
      ? t('{folder}, in {drive, select, dagboard {your dagboard.ai account} other {{name}}}', { ...driveOf(drive), folder: name })
      : name;

/** Where the workspace is kept, as "Kept in" says it: this browser, and the folder, drive or repo. */
export const locationOf = ({ location, folder }: WorkspaceStorageStatus) =>
  ({
    browser: t('This browser, for {host}', { host: window.location.host }),
    folder: folder?.repo
      ? t(
          'This browser, and the branch {branch} of the repo {repo} on {host}',
          {
            branch: folder.repo.branch,
            repo: folder.repo.path,
            host: hostName(folder.repo.host),
          }
        )
      : folder?.drive
        ? t('This browser, and the folder {folder} in {drive, select, dagboard {your dagboard.ai account} other {{name}}}', {
            ...driveOf(folder.drive),
            folder: folder.name,
          })
        : t('This browser, and the folder {folder}', {
            folder: folder?.name ?? '',
          }),
  })[location];

/** How to share a folder in the app's own folder with the drive's own sharing. */
export function sharingIn({ id, name }: WorkspaceDrive, folder: string): string {
  switch (id) {
    case 'google-drive':
      return t(
        'In {drive}, open My Drive, then {app}, right-click {folder} and choose Share. Others find it under Shared with me.',
        { drive: name, app: APP_FOLDER, folder }
      );
    case 'onedrive':
      return t(
        'In {drive}, open My files, then Apps, then {app}, select {folder} and choose Share. Others find it under Shared.',
        { drive: name, app: APP_FOLDER, folder }
      );
    case 'dropbox':
      return t(
        'In {drive}, open Apps, then {app}, select {folder} and choose Share. Others find it in their own {drive}.',
        { drive: name, app: APP_FOLDER, folder }
      );
    case ACCOUNT:
      return t('Only you can open {folder} in your dagboard.ai account.', {
        folder,
      });
  }
}

/** The space the site uses, and of how much, where the browser says. */
export const sizesOf = ({ usage, quota }: WorkspaceStorageStatus) => {
  if (usage === undefined) return t('Not known');
  if (quota === undefined) return formatBytes(usage);
  return t('{used} of {quota}', {
    used: formatBytes(usage),
    quota: formatBytes(quota),
  });
};
