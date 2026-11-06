// The choice an import offers when the workspace already has some of a bundle's ids: keep the
// workspace's own, or replace them with the bundle's. `hasExisting` in bundle-preview.ts says
// when to show it.
import { Radio, Stack } from '@mantine/core';
import type { BundleConflicts } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

/** Keep mine or Replace mine, for the ids the workspace already has. */
export function ConflictsChoice({
  value,
  onChange,
}: {
  value: BundleConflicts;
  onChange: (value: BundleConflicts) => void;
}) {
  return (
    <Radio.Group
      value={value}
      onChange={(next) => onChange(next as BundleConflicts)}
      label={t('Some of these are already in your workspace')}
    >
      <Stack gap="xs" mt="xs">
        <Radio
          value="skip"
          label={t('Keep mine')}
          description={t("Import only what's new, and leave yours as they are")}
        />
        <Radio
          value="replace"
          label={t('Replace mine')}
          description={t("Overwrite yours with the bundle's")}
        />
      </Stack>
    </Radio.Group>
  );
}
