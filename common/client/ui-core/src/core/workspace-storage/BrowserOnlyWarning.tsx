// Workspace storage's warning while this browser is the only place the workspace is kept.
import { Alert, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

/**
 * The warning while this browser is the only place the workspace is kept: a browser can delete a
 * site's data without asking, so it advises a folder or a repo, where the dropdown offers one.
 */
export function BrowserOnlyWarning({ elsewhere }: { elsewhere: boolean }) {
  return (
    <Alert
      color="yellow"
      mt="sm"
      title={t('The browser can delete the workspace')}
      data-testid="storage-browser-warning"
    >
      <Text size="xs">
        {t(
          'A browser can clear what a site keeps without asking: when storage runs low, when its site data is cleared, or when a private window closes.'
        )}
        {elsewhere &&
          ` ${t('To keep the workspace safe, choose a folder or a repo above.')}`}
      </Text>
    </Alert>
  );
}
