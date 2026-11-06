// Add a source's folder in a cloud drive: once the user signed in to the drive picked,
// the folders in the app's folder there, or another one picked in the drive's own picker, such as
// one shared with them (DriveFolderList), and the folder chosen. Whether the account may
// change the folder, and whether it's someone else's, the backend says as the dialog adds it.
import { useState } from 'react';
import { Button, Group, Stack, Text } from '@mantine/core';
import type { SourceDrive, WorkspaceDriveFolder } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { DriveFolderList } from '../bundles/sources/drives.tsx';
import type { SourcePlaceProps } from './source-places.ts';

export function CloudSourceTab({
  drive,
  onRequest,
}: SourcePlaceProps & { drive: SourceDrive }) {
  const [folder, setFolder] = useState<WorkspaceDriveFolder>();

  if (folder === undefined) {
    return (
      <DriveFolderList
        drive={drive}
        signInText={t('Sign in to {drive} to add a folder from it.', { drive: drive.name })}
        choose={(chosen) => {
          setFolder(chosen);
          onRequest({
            kind: 'cloud',
            drive: { drive: drive.id, id: chosen.id, name: chosen.name },
          });
        }}
      />
    );
  }
  return (
    <Stack gap="xs">
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm" truncate data-testid="source-drive-folder">
          {t('{folder} in {drive}', { folder: folder.name, drive: drive.name })}
        </Text>
        <Button
          variant="default"
          style={{ flexShrink: 0 }}
          onClick={() => {
            setFolder(undefined);
            onRequest(undefined);
          }}
          data-testid="source-choose-drive-folder"
        >
          {t('Choose another…')}
        </Button>
      </Group>
    </Stack>
  );
}
