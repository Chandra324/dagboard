// An installed package in the Widgets section's list, with Remove.
import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import type { InstalledWidget } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { useWidgetSources } from '../useWidgetSources.ts';
import { PackageDetails } from './PackageDetails.tsx';
import { RemoveConfirm } from './RemoveConfirm.tsx';
import { useRemoveInPlace } from './useRemoveInPlace.ts';

/**
 * A package installed: its widget, licence, repository, file and hash, and Remove, which asks first
 * in place, since a modal would open under the Settings dialog. One that goes with others says so
 * as the edition's shell slot does.
 */
export function InstalledPackage({ widget }: { widget: InstalledWidget }) {
  const { record } = widget;
  const removal = useWidgetSources().removal(record);
  const { removing, confirming, failed, ask, cancel, confirm } =
    useRemoveInPlace(record.name);

  return (
    <Paper withBorder p="xs" data-testid="installed-widget">
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={2}>
          <PackageDetails widget={widget} />
          {failed !== undefined && (
            <Text size="xs" c="red">
              {t("Couldn't remove it: {error}", { error: failed })}
            </Text>
          )}
        </Stack>
        {!confirming && (
          <Button
            variant="subtle"
            color="red"
            size="xs"
            loading={removing}
            data-testid="remove-widget"
            onClick={ask}
          >
            {t('Remove')}
          </Button>
        )}
      </Group>
      {confirming && (
        <RemoveConfirm
          name={record.name}
          removal={removal}
          onCancel={cancel}
          onConfirm={confirm}
        />
      )}
    </Paper>
  );
}
