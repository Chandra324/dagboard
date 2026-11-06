// The parts that the Input and Viz Brick pickers share: the search, a widget's name on its
// card, and what the picker says when the search matches none of its widgets.
import { t } from '@microquant/model/core/i18n/locale';
import { Text } from '@mantine/core';

import type { PickerKind } from './AskForWidget.tsx';

/**
 * Whether the search, ignoring case and the spaces around it, is in a widget's name: every widget
 * for an empty one.
 */
export function matchesSearch(
  { subType }: { subType: string },
  search: string
): boolean {
  return subType.toLowerCase().includes(search.trim().toLowerCase());
}

/** What the picker says when its search matches none of its widgets. */
export function NoWidgetMatches({
  kind,
  search,
}: {
  kind: PickerKind;
  search: string;
}) {
  return (
    <Text
      c="dimmed"
      size="sm"
      ta="center"
      my="md"
      role="status"
      data-testid="no-widget-matches"
    >
      {kind === 'input'
        ? t('No Input Brick matches "{search}"', { search: search.trim() })
        : t('No Viz Brick matches "{search}"', { search: search.trim() })}
    </Text>
  );
}
