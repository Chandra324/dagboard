// What the Widgets section says of an installed package, above its Remove.
import { Anchor, Text } from '@mantine/core';
import type { InstalledWidget } from '@microquant/api-core';
import { formatDate, t } from '@microquant/model/core/i18n/locale';

import { BuiltFrom } from '../BuiltFrom.tsx';
import { fromNpm } from '../package-sources.ts';

/**
 * A package's name and version, its widget, licence and repository, where it came from and its
 * SHA-256, and why it can't be shown. The workspace's own widget says the assistant made it, in
 * place of its licence, repository and source. One from a source with provenance shows the repo
 * and commit it was built from, linked, and one from npm without it that it isn't verified.
 */
export function PackageDetails({ widget }: { widget: InstalledWidget }) {
  const { record, pkg, problem } = widget;
  return (
    <>
      <Text size="sm" fw={500}>
        {record.name} {record.version}
      </Text>
      {pkg && record.own === true && (
        <Text size="xs">
          {t(
            '{widget}, {kind, select, input {an input} other {a visualization}}. Made by the assistant for this workspace.',
            {
              widget: pkg.manifest.widget.subType,
              kind: pkg.manifest.widget.kind,
            }
          )}
        </Text>
      )}
      {pkg && record.own !== true && (
        <Text size="xs">
          {t(
            '{widget}, {kind, select, input {an input} other {a visualization}}. Licence: {license}.',
            {
              widget: pkg.manifest.widget.subType,
              kind: pkg.manifest.widget.kind,
              license: pkg.manifest.license,
            }
          )}{' '}
          <Anchor
            size="xs"
            href={pkg.manifest.repository}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('Source')}
          </Anchor>
        </Text>
      )}
      <Text size="xs" c="dimmed">
        {record.own === true
          ? t('Made on {date}.', {
              date: formatDate(new Date(record.installed)),
            })
          : t('From {source}, on {date}.', {
              source: record.source,
              date: formatDate(new Date(record.installed)),
            })}{' '}
        {t('SHA-256')}{' '}
        <span title={record.sha256}>{record.sha256.slice(0, 12)}…</span>
      </Text>
      {record.provenance && <BuiltFrom provenance={record.provenance} />}
      {fromNpm(record) && !record.provenance && (
        <Text size="xs" c="orange" data-testid="widget-not-verified">
          {t(
            'Not verified: installed before the app checked provenance and publishers.'
          )}
        </Text>
      )}
      {problem !== undefined && (
        <Text size="xs" c="red" data-testid="widget-problem">
          {t("Can't be shown: {problem}", { problem })}
        </Text>
      )}
    </>
  );
}
