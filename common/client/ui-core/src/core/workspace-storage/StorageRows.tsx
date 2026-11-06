// The workspace's storage, for a backend with the storage port, as Settings' Storage shows
// it, as ruled groups: Workspace storage, one choice from a dropdown of where the workspace is kept,
// read and written, with this browser always keeping a copy and, while it's the only place, a
// warning that the browser can clear it; then how much space the site uses, whether the browser
// keeps its copy when space runs low and a button that asks it to. Where the port can keep the
// workspace in a folder too, the dropdown offers it, and then the group says how the
// folder's syncs go, with its buttons and Sync now, and offers to upgrade a folder that keeps the
// workspace in the earlier releases' layout. Where the app offers cloud drives,
// on any browser, it offers each too: the user signs in, from the click, then chooses or makes the
// folder in place (DriveFolders.tsx), and a folder in a drive shows as a folder does, with its
// drive, a sign-in again for lost access, and sign-out. Where the app offers accounts, the
// subscriber's dagboard.ai account is one more such place, whose sign-in is the
// account's. In any browser, it offers a repo on a git host too, chosen in place
// (RepoChooser.tsx) with the user's own token, and a repo shows as a folder does, with a new token
// in place for a token lost or refused. The dropdown groups the git hosts under Git server, with a
// repo on a git server the user names by its URL, at an https URL or on this device,
// chosen by its URL with the server's own token, or none (ServerRepoChooser). Share via git's modal
// shows the folder on the device, for git, as "Kept in", and the drives apart, as its cloud option,
// with how to share the folder with the drive's own sharing; its cloud option doesn't offer the
// account, since only the subscriber opens a folder there. A folder on the device is a git repo too, whose history the app keeps,
// which a switch turns off as the folder is chosen, or on and off while it's kept. A sync that
// would delete or replace the user's work in this browser stops for their word, and the sync row
// shows what it would do, with Continue, Keep them and Cancel (SyncReview.tsx), as it shows what
// the first sync with a place just chosen adds to each side, with Continue and Cancel, which Share
// via git's places show too, where the place is chosen, or, where the place keeps another
// workspace, both workspaces, with a choice of the one to keep. Once the user continues a sync that
// deletes or replaces, the row offers Undo last sync, with what it brings back, until the next
// sync they confirm. The rows are put together here from their parts beside this file: the
// dropdown's places (storage-options.ts), what a place picked asks for (StorageSetup.tsx), the
// folder's buttons and lines (useFolderParts.tsx), its git history (FolderHistory.tsx) and the
// space used (SpaceUsed.tsx).
import { useState } from 'react';
import { Box, Input, Select, Stack, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import { SettingsGroup } from '../user-settings/SettingsParts.tsx';
import { BrowserOnlyWarning } from './BrowserOnlyWarning.tsx';
import { ACCOUNT, driveOf } from './DriveFolders.tsx';
import { FolderHistory } from './FolderHistory.tsx';
import { hostName } from './RepoChooser.tsx';
import { SpaceUsed } from './SpaceUsed.tsx';
import { BROWSER, keptIn, useStorageOptions } from './storage-options.ts';
import { folderLine, locationOf, sharingIn } from './storage-text.ts';
import { StorageSetup } from './StorageSetup.tsx';
import { useFolderParts } from './useFolderParts.tsx';
import { useStorageStatus } from './workspace-storage.ts';

export { storageLabel } from './storage-options.ts';

/**
 * Where the workspace is kept, and the folder's buttons where the port has them, as Share via git
 * shows it for git: a folder on this device, and no drive, whose folder the cloud option shows.
 */
export function KeptIn() {
  const { data } = useStorageStatus();
  const { buttons, lines } = useFolderParts({
    device: true,
    drives: false,
    account: false,
    repos: false,
  });
  // A folder in a drive has its buttons under the cloud option, and one in the account here
  const drive = data?.folder?.drive;
  const inDrive = drive !== undefined && drive.id !== ACCOUNT;

  return (
    <Input.Wrapper label={t('Kept in')}>
      <Stack gap={4} align="flex-start">
        <Text size="sm" data-testid="storage-location">
          {data && locationOf(data)}
        </Text>
        {inDrive ? (
          <Text size="xs" c="dimmed">
            {t(
              'Choose In a cloud drive to manage it. To use a folder on this device instead, first keep it in this browser only there.'
            )}
          </Text>
        ) : (
          <>
            {buttons}
            {lines}
          </>
        )}
      </Stack>
    </Input.Wrapper>
  );
}

/**
 * Share via git's cloud option: the workspace kept in a folder in a cloud drive, with the
 * drive's buttons, and how to share the folder with the drive's own sharing once it's there. A
 * workspace kept in a folder on the device goes back to the browser alone first.
 */
export function KeptInDrive() {
  const { data } = useStorageStatus();
  const { buttons, lines } = useFolderParts({
    device: false,
    drives: true,
    account: false,
    repos: false,
  });
  const folder = data?.location === 'folder' ? data.folder : undefined;

  if (folder && (!folder.drive || folder.drive.id === ACCOUNT || folder.repo)) {
    return (
      <Text size="xs" c="dimmed" data-testid="share-drive-device">
        {folder.repo
          ? t('The workspace is kept in the repo {repo} on {host}.', {
              repo: folder.repo.path,
              host: hostName(folder.repo.host),
            })
          : folder.drive
            ? t(
                'The workspace is kept in the folder {folder} in {drive, select, dagboard {your dagboard.ai account} other {{name}}}, which only you can open.',
                { ...driveOf(folder.drive), folder: folder.name }
              )
            : t('The workspace is kept in the folder {folder} on this device.', {
                folder: folder.name,
              })}{' '}
        {t('To use a drive instead, first keep it in this browser only.')}
      </Text>
    );
  }
  return (
    <Stack gap={4} align="flex-start">
      {folder?.drive && (
        <Text size="sm" data-testid="share-drive-location">
          {t('The folder {folder} in {drive, select, dagboard {your dagboard.ai account} other {{name}}}', {
            ...driveOf(folder.drive),
            folder: folder.name,
          })}
        </Text>
      )}
      {buttons}
      {lines}
      {data && (
        <Text size="xs" data-testid="share-drive-steps">
          {folder?.drive
            ? sharingIn(folder.drive, folder.name)
            : t(
                "Then share the folder from the drive. The people you share it with get the workspace's files there."
              )}
        </Text>
      )}
    </Stack>
  );
}

/**
 * Storage's Workspace storage: where the workspace is kept, read and written, as one choice
 * from a dropdown, with this browser always keeping a copy. Choosing another place asks only what
 * it needs, in place: a folder from the picker, a sign-in to the drive and its folder, or a repo
 * and a token, and the dropdown goes back to where the workspace is kept once that's done or
 * cancelled. The place chosen shows how its syncs go, with Sync now and its other buttons. While
 * the workspace is kept in this browser alone, a warning stays under the dropdown, since the
 * browser can delete it without asking. A second group shows the space the site uses, and whether
 * the browser keeps its copy when space runs low.
 */
export function WorkspaceStorage() {
  const { data } = useStorageStatus();
  const options = useStorageOptions(data);
  const { buttons, lines } = useFolderParts({
    device: true,
    drives: true,
    account: true,
    repos: true,
    browser: false,
    sync: true,
  });
  // The place the user picked, while they set it up
  const [picked, setPicked] = useState<string>();
  const current = data && keptIn(data);
  const folder = data?.location === 'folder' ? data.folder : undefined;

  return (
    <Box data-testid="workspace-storage">
      <SettingsGroup>
        <Select
          label={t('Workspace storage')}
          description={t('This browser keeps a copy too.')}
          inputWrapperOrder={['label', 'description', 'input']}
          styles={{ wrapper: { maxWidth: 320 } }}
          data={options}
          value={picked ?? current ?? null}
          allowDeselect={false}
          disabled={data === undefined}
          onChange={(value) =>
            setPicked(value === null || value === current ? undefined : value)
          }
          data-testid="storage-choice"
        />
        {current === BROWSER && (
          <BrowserOnlyWarning elsewhere={options.length > 1} />
        )}
        <Stack gap={4} mt="xs" align="flex-start">
          {picked !== undefined ? (
            <StorageSetup
              key={picked}
              option={picked}
              from={folder}
              onDone={() => setPicked(undefined)}
            />
          ) : (
            <>
              {folder && (
                <Text size="sm" data-testid="storage-location">
                  {folderLine(folder)}
                </Text>
              )}
              {/* The offers to keep it elsewhere are the dropdown's */}
              {folder && buttons.length > 0 && (
                <Box style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {buttons}
                </Box>
              )}
              {folder && lines}
              {folder && <FolderHistory folder={folder} />}
            </>
          )}
        </Stack>
      </SettingsGroup>
      <SpaceUsed status={data} />
    </Box>
  );
}
