// The steps of Restore from a backup before its preview: the pick, the reading of the picked file,
// and the file the backend can't read as a bundle.
import { Alert, Group, Loader, Stack, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import { BundlePicker } from './BundlePicker.tsx';

type OnPick = (file: File | null) => void;

/** What a backup is, and the button that picks one. */
export function PickBackup({ onPick }: { onPick: OnPick }) {
  return (
    <Stack>
      <Text size="sm">
        {t(
          "A backup is a .zip of dagboards, with their Logic Bricks and results, that this app exported, and a workspace's backup also holds its settings and appearance. You'll see what it holds before anything is imported."
        )}
      </Text>
      <Group justify="flex-end">
        <BundlePicker label={t('Choose a backup')} onPick={onPick} primary />
      </Group>
    </Stack>
  );
}

/** The picked file, while it is read and previewed. */
export function ReadingBackup({ name }: { name: string }) {
  return (
    <Group gap="sm">
      <Loader size="sm" />
      <Text size="sm">{t('Reading {name}…', { name })}</Text>
    </Group>
  );
}

/** Why the picked file isn't a bundle the backend reads, with a button to pick another. */
export function RefusedFile({
  name,
  message,
  onPick,
}: {
  name: string;
  message: string;
  onPick: OnPick;
}) {
  return (
    <Stack>
      <Alert color="red" title={t("This file isn't a backup this app reads")}>
        {name}: {message}
      </Alert>
      <Group justify="flex-end">
        <BundlePicker label={t('Choose another file')} onPick={onPick} primary />
      </Group>
    </Stack>
  );
}
