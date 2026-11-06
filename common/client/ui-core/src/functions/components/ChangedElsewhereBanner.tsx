// Over a brick's page whose stored brick changed elsewhere while the page has unsaved edits, as a
// folder's sync brings in a change made on disk, or another tab saves it: the page keeps the
// edits until the user loads the stored code, or keeps the edits, which a save then writes over it.
import { Alert, Button, Group, Stack, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

export function ChangedElsewhereBanner({
  onLoad,
  onKeep,
}: {
  onLoad: () => void;
  onKeep: () => void;
}) {
  return (
    <Alert
      color="yellow"
      radius={0}
      title={t('This Logic Brick changed elsewhere')}
      data-testid="brick-changed-elsewhere"
      className="display-none-during-browser-print"
    >
      <Stack gap="xs">
        <Text size="sm">
          {t(
            'Its saved code changed, in its folder or in another tab, while you have unsaved edits here. Load the saved code, or keep your edits, which saving writes over it.'
          )}
        </Text>
        <Group gap="sm">
          <Button size="xs" onClick={onLoad} data-testid="load-saved-code">
            {t('Load the saved code')}
          </Button>
          <Button size="xs" variant="default" onClick={onKeep}>
            {t('Keep my edits')}
          </Button>
        </Group>
      </Stack>
    </Alert>
  );
}
