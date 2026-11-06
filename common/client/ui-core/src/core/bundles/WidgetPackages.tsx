// The outside widget packages a bundle carries, as its preview and the trust dialog list them, with
// their licences and sources. Each runs in a sandboxed frame of its own.
import { Anchor, Group, Stack, Text, Title } from '@mantine/core';
import type { BundleWidget } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { InWorkspace } from './PreviewParts.tsx';

/**
 * The outside widget packages a bundle carries: each with its widget, licence, source
 * and SHA-256, whether one of its name is installed, and why it can't be, when it can't.
 */
export function WidgetPackages({ widgets }: { widgets: BundleWidget[] }) {
  return (
    <Stack gap={4} data-testid="bundle-widgets">
      <Title order={6}>{t('Outside widgets')}</Title>
      <Text size="xs" c="dimmed">
        {t(
          "Each runs in a sandboxed frame of its own: it gets only its own slot's values, and can't reach your data, your AI key or the network."
        )}
      </Text>
      {widgets.map(
        ({
          name,
          version,
          sha256,
          license,
          repository,
          kind,
          subType,
          exists,
          refused,
        }) => (
          <Stack key={name} gap={0} data-testid="bundle-widget">
            <Group gap="xs">
              <Text size="sm" fw={500}>
                {name} {version}
              </Text>
              {exists && <InWorkspace />}
            </Group>
            <Text size="xs">
              {t(
                '{widget}, {kind, select, input {an input} other {a visualization}}. Licence: {license}.',
                { widget: subType, kind, license }
              )}{' '}
              <Anchor
                size="xs"
                href={repository}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('Source')}
              </Anchor>
              <Text span size="xs" c="dimmed" title={sha256}>
                {' '}
                {t('SHA-256 {hash}…', { hash: sha256.slice(0, 12) })}
              </Text>
            </Text>
            {refused !== undefined && (
              <Text size="xs" c="orange" data-testid="bundle-widget-refused">
                {t("Won't be installed: {reason}", { reason: refused })}
              </Text>
            )}
          </Stack>
        )
      )}
    </Stack>
  );
}
