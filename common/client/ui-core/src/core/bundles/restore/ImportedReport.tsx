// The last step of Restore from a backup: what the import wrote and what it skipped, by kind, what
// the app lacks to run it, and a button that opens the dagboard when it imported only one.
import { Button, Group, Stack, Text, Title } from '@mantine/core';
import type { BundleImport } from '@microquant/api-core';
import { displayText } from '@microquant/contracts/names';
import { t } from '@microquant/model/core/i18n/locale';

import { settingsName } from '../bundle-preview.ts';
import { Missing } from '../Missing.tsx';

/** What the import did, with Done, and Open when it imported one dagboard. */
export function ImportedReport({
  result,
  onOpen,
  onDone,
}: {
  result: BundleImport;
  onOpen: (dagboard: string) => void;
  onDone: () => void;
}) {
  const { imported, skipped, missingRuntimes, missingBricks } = result;
  const [only] = imported.dagboards;
  return (
    <Stack>
      <IdsSection
        title={t('Imported')}
        ids={imported}
        testId="bundle-imported"
      />
      <IdsSection
        title={t("Kept yours, and skipped the backup's")}
        ids={skipped}
        testId="bundle-skipped"
      />
      {isEmpty(imported) && (
        <Text size="sm">{t('Nothing was imported.')}</Text>
      )}
      <Missing runtimes={missingRuntimes} bricks={missingBricks} when="will" />
      <Group justify="flex-end">
        {imported.dagboards.length === 1 && (
          <Button variant="default" onClick={() => onOpen(only!)}>
            {t('Open {name}', { name: only! })}
          </Button>
        )}
        <Button onClick={onDone}>{t('Done')}</Button>
      </Group>
    </Stack>
  );
}

/** What an import wrote, or skipped, by kind. Nothing when there is none. */
function IdsSection({
  title,
  ids,
  testId,
}: {
  title: string;
  ids: BundleImport['imported'];
  testId: string;
}) {
  if (isEmpty(ids)) return null;
  return (
    <Stack gap={4} data-testid={testId}>
      <Title order={6}>{title}</Title>
      {ids.dagboards.length > 0 && (
        <Text size="sm">
          {t('{count, plural, one {# dagboard} other {# dagboards}}: {ids}', {
            count: ids.dagboards.length,
            ids: ids.dagboards.join(', '),
          })}
        </Text>
      )}
      {ids.functions.length > 0 && (
        <Text size="sm">
          {t(
            '{count, plural, one {# Logic Brick} other {# Logic Bricks}}: {ids}',
            {
              count: ids.functions.length,
              ids: ids.functions.map((id) => displayText(id)).join(', '),
            }
          )}
        </Text>
      )}
      {ids.data.length > 0 && (
        <Text size="sm">
          {t('{count, plural, one {# data file} other {# data files}}', {
            count: ids.data.length,
          })}
        </Text>
      )}
      {ids.settings.length > 0 && (
        <Text size="sm">{settingsName(ids.settings)}</Text>
      )}
      {(ids.widgets ?? []).length > 0 && (
        <Text size="sm">
          {t(
            '{count, plural, one {# outside widget} other {# outside widgets}}: {ids}',
            { count: ids.widgets!.length, ids: ids.widgets!.join(', ') }
          )}
        </Text>
      )}
    </Stack>
  );
}

/** Whether an import wrote, or skipped, nothing at all. */
const isEmpty = ({
  dagboards,
  functions,
  data,
  settings,
  widgets = [],
}: BundleImport['imported']) =>
  dagboards.length +
    functions.length +
    data.length +
    settings.length +
    widgets.length ===
  0;
