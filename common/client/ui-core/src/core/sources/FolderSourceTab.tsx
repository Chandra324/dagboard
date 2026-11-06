// Add a source's folder on this device: the browser's folder picker, which asks the user to let the
// app read and write the folder they choose, and the folder chosen.
import { useState } from 'react';
import { Alert, Button, Group, Text } from '@mantine/core';
import type { StorageFolderHandle } from '@microquant/contracts/storage';
import { t } from '@microquant/model/core/i18n/locale';

import { rejectionMessage } from '../backend/errors.ts';
import type { SourcePlaceProps } from './source-places.ts';

export function FolderSourceTab({ sources, onRequest }: SourcePlaceProps) {
  const [folder, setFolder] = useState<StorageFolderHandle>();
  const [failed, setFailed] = useState<string>();

  const choose = async () => {
    setFailed(undefined);
    try {
      const picked = await sources.pickFolder!();
      // Closing the picker keeps the folder chosen before
      if (picked === undefined) return;
      setFolder(picked);
      onRequest({ kind: 'folder', folder: picked });
    } catch (error) {
      setFailed(await rejectionMessage(error));
    }
  };

  return (
    <>
      {failed && (
        <Alert color="red" title={t("Couldn't open the folder")}>
          {failed}
        </Alert>
      )}
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm" truncate data-testid="source-folder">
          {folder ? folder.name : t('No folder chosen yet.')}
        </Text>
        <Button
          variant="default"
          style={{ flexShrink: 0 }}
          onClick={() => void choose()}
          data-testid="source-choose-folder"
        >
          {folder ? t('Choose another…') : t('Choose a folder…')}
        </Button>
      </Group>
    </>
  );
}
