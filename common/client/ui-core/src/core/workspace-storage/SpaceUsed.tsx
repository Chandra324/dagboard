// Storage's Space used: how much the site uses, whether the browser keeps its copy of the
// workspace when storage is low, and the button that asks it to.
import { useState } from 'react';
import { Group, Stack, Text } from '@mantine/core';
import type { WorkspaceStorageStatus } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';
import { useQueryClient } from '@tanstack/react-query';

import { useBackend } from '../backend/BackendProvider.tsx';
import { CardButton, SettingsGroup } from '../user-settings/SettingsParts.tsx';
import { sizesOf } from './storage-text.ts';
import { askToKeep } from './workspace-storage.ts';

/**
 * The space group, once the status is read. Workspace storage keeps it mounted from the start, so
 * the browser's answer to Ask the browser stays shown while the status is read again.
 */
export function SpaceUsed({
  status: data,
}: {
  status: WorkspaceStorageStatus | undefined;
}) {
  const { storage } = useBackend();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState(false);

  const ask = async () => {
    setAsking(true);
    try {
      setRefused(!(await askToKeep(storage!, queryClient)));
    } finally {
      setAsking(false);
    }
  };

  if (!data) return null;
  return (
    <SettingsGroup>
      <Stack gap={4} align="flex-start">
        <Text size="sm" fw={500}>
          {t('Space used')}
        </Text>
        <Text size="xs" c="dimmed" data-testid="storage-usage">
          {sizesOf(data)}
        </Text>
        <Group gap="xs">
          <Text size="xs" c="dimmed" data-testid="storage-persisted">
            {data.persisted
              ? t('The browser keeps its copy when storage is low.')
              : t('The browser may clear its copy when storage is low.')}
          </Text>
          {!data.persisted && (
            <CardButton loading={asking} onClick={() => void ask()}>
              {t('Ask the browser')}
            </CardButton>
          )}
        </Group>
        {refused && !data.persisted && (
          <Text size="xs" c="dimmed" data-testid="storage-refused">
            {t(
              'The browser refused. Install the app, or in Safari add it to the Dock or Home Screen, then ask again.'
            )}
          </Text>
        )}
      </Stack>
    </SettingsGroup>
  );
}
