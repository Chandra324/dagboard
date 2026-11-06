import { t } from '@microquant/model/core/i18n/locale';
import { Alert, Button, Center, Stack, Text } from '@mantine/core';

/**
 * The code editor's place when Monaco didn't load, as when its code didn't download: a reload
 * fetches it again, since the page may keep the failed download until then.
 */
export function MonacoLoadFailed({ reload = () => location.reload() }: { reload?: () => void }) {
  return (
    <Center h="100%" p="md">
      <Alert color="red" title={t("The code editor didn't load")} maw={480} w="100%">
        <Stack gap="xs" align="flex-start">
          <Text size="sm">
            {t('Its code didn\'t download, as when the connection drops. Reload the page to try again.')}
          </Text>
          <Button size="xs" variant="default" onClick={reload}>
            {t('Reload')}
          </Button>
        </Stack>
      </Alert>
    </Center>
  );
}
