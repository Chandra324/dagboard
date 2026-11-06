// The Widgets section's list of the packages installed.
import { Input, Stack, Text } from '@mantine/core';
import type { InstalledWidget } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { InstalledPackage } from './InstalledPackage.tsx';

/** The packages `installed`, or None yet once the list is read and empty. */
export function InstalledPackages({
  installed,
  isPending,
}: {
  installed: InstalledWidget[];
  isPending: boolean;
}) {
  return (
    <Input.Wrapper label={t('Installed')}>
      {!isPending && installed.length === 0 && (
        <Text size="sm" mt={4} data-testid="no-widgets">
          {t('None yet.')}
        </Text>
      )}
      <Stack gap="xs" mt={4}>
        {installed.map((widget) => (
          <InstalledPackage key={widget.record.name} widget={widget} />
        ))}
      </Stack>
    </Input.Wrapper>
  );
}
