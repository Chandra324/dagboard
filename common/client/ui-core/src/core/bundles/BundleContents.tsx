// What a bundle holds, as its preview lists it before an import: its dagboards, Logic Bricks, data
// files, settings and outside widget packages, with what the workspace already has marked.
import { Badge, Group, Stack, Text } from '@mantine/core';
import type { BundlePreview } from '@microquant/api-core';
import { displayText } from '@microquant/contracts/names';
import { t } from '@microquant/model/core/i18n/locale';

import { settingsName } from './bundle-preview.ts';
import { InWorkspace, Section } from './PreviewParts.tsx';
import { WidgetPackages } from './WidgetPackages.tsx';

/** The bundle's dagboards, bricks, data files, settings and widget packages, with what the workspace already has marked. */
export function BundleContents({ preview }: { preview: BundlePreview }) {
  const existingData = preview.data.filter(({ exists }) => exists).length;
  return (
    <Stack gap="sm">
      <Section title={t('Dagboards')} empty={t('No dagboards')}>
        {preview.dagboards.map(({ id, searchMetadata, snapshot, exists }) => {
          const description = searchMetadata?.singleValue?.description;
          const tags = searchMetadata?.multiValue?.tags?.items ?? [];
          return (
            <Stack key={id} gap={2} data-testid="bundle-dagboard">
              <Group gap="xs">
                <Text size="sm" fw={500}>
                  {id}
                </Text>
                {snapshot && (
                  <Badge size="sm" variant="light" color="gray">
                    {t('with results')}
                  </Badge>
                )}
                {exists && <InWorkspace />}
              </Group>
              {description && (
                <Text size="xs" c="dimmed">
                  {description}
                </Text>
              )}
              {tags.length > 0 && (
                <Group gap={4}>
                  {tags.map((tag) => (
                    <Badge key={tag} size="xs" variant="outline">
                      {tag}
                    </Badge>
                  ))}
                </Group>
              )}
            </Stack>
          );
        })}
      </Section>
      <Section title={t('Logic Bricks')} empty={t('No Logic Bricks')}>
        {preview.functions.map(({ id, exists }) => (
          <Group key={id} gap="xs" data-testid="bundle-brick">
            <Text size="sm">{displayText(id)}</Text>
            {exists && <InWorkspace />}
          </Group>
        ))}
      </Section>
      {preview.data.length > 0 && (
        <Text size="sm" data-testid="bundle-data">
          {existingData > 0
            ? t(
                '{count, plural, one {# data file} other {# data files}}, {existing} already in your workspace',
                { count: preview.data.length, existing: existingData }
              )
            : t('{count, plural, one {# data file} other {# data files}}', {
                count: preview.data.length,
              })}
        </Text>
      )}
      {preview.settings.length > 0 && (
        <Group gap="xs" data-testid="bundle-settings">
          <Text size="sm">
            {settingsName(preview.settings.map(({ type }) => type))}
          </Text>
          {preview.settings.some(({ exists }) => exists) && <InWorkspace />}
        </Group>
      )}
      {preview.widgets !== undefined && preview.widgets.length > 0 && (
        <WidgetPackages widgets={preview.widgets} />
      )}
    </Stack>
  );
}
