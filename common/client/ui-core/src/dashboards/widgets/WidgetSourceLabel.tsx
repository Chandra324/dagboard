import { t } from '@microquant/model/core/i18n/locale';
import { Text } from '@mantine/core';

import type { WidgetSource } from './widgetRegistry.ts';

/**
 * Where a widget in the selectors comes from: Built-in, the name and version of the
 * package installed, whose widget runs in a sandboxed frame, or the assistant, for the workspace's
 * own widget, which runs in one too.
 */
export function WidgetSourceLabel({
  id,
  source,
}: {
  id?: string;
  source?: WidgetSource;
}) {
  return (
    <Text
      id={id}
      size="xs"
      c="dimmed"
      ta="center"
      data-testid="widget-source"
      title={
        source?.own
          ? t(
              "{name} {version}, made by the assistant. It runs sandboxed, apart from the app and the workspace's data.",
              { name: source.name, version: source.version }
            )
          : source
            ? t(
                "Installed from a package. It runs sandboxed, apart from the app and the workspace's data."
              )
            : undefined
      }
    >
      {source?.own
        ? t('Made with the assistant')
        : source
          ? `${source.name} ${source.version}`
          : t('Built-in')}
    </Text>
  );
}
