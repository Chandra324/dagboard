import { t } from '@microquant/model/core/i18n/locale';
import { Button, Group } from '@mantine/core';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import { useBackend } from '../backend/BackendProvider.tsx';
import {
  CONVERT_CODE_ICON,
  convertsCode,
} from '../code-import/useCodeImportStore.ts';
import useOverlayStore from '../hooks/useOverlayStore.ts';

/**
 * Convert a notebook or code, above the dagboards' list, for a backend that converts code. The
 * workspace's backup and restore are in Settings' Storage.
 */
export function WorkspaceButtons() {
  const backend = useBackend();
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);

  if (!convertsCode(backend)) return null;

  return (
    <Group justify="flex-end" gap="xs" px="sm" pt="sm">
      <Button
        variant="default"
        size="xs"
        leftSection={<CustomIconWrapper icon={CONVERT_CODE_ICON} size="sm" />}
        onClick={() => setActiveOverlay({ type: 'convertCode' })}
      >
        {t('Convert a notebook or code')}
      </Button>
    </Group>
  );
}
