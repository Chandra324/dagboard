import { useState } from 'react';
import { Anchor, Checkbox, Stack, Text, TextInput } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';

import { PlaceRow } from '../../../core/bundles/ShareParts.tsx';
import { folderLink } from '../share.ts';
import { LinkField } from './LinkParts.tsx';
import { useShareViaGit } from './useShareViaGit.ts';

/**
 * In a folder without git: its link, by the name or path the others know the folder by, once the
 * sharer says the folder is shared or synced with them, since the app can't tell.
 */
export function FolderLink({
  folder,
  dagboard,
  onClose,
}: {
  folder: string;
  dagboard: string;
  onClose: () => void;
}) {
  const [path, setPath] = useState(folder);
  const [shared, setShared] = useState(false);
  const shareViaGit = useShareViaGit(onClose);
  const where = path.trim();

  return (
    <Stack gap="md">
      <PlaceRow
        icon="tabler:folder"
        place={folder}
        line={t(
          'Its link opens it for people who have this folder too, shared or synced.'
        )}
      />
      <TextInput
        label={t('Folder path')}
        description={t('The name or path the others know it by.')}
        value={path}
        onChange={(event) => setPath(event.currentTarget.value)}
      />
      <Checkbox
        label={t('They have this folder, shared or synced')}
        checked={shared}
        onChange={(event) => setShared(event.currentTarget.checked)}
      />
      {shared && where !== '' && (
        <LinkField link={folderLink(where, dagboard)} />
      )}
      <Text size="xs" c="dimmed">
        {tNodes('To share it with anyone, use {link}.', {
          link: (
            <Anchor component="button" size="xs" onClick={shareViaGit}>
              {t('Share via git')}
            </Anchor>
          ),
        })}
      </Text>
    </Stack>
  );
}
