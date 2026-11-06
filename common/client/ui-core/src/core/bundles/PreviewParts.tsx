// The small parts that the views of a bundle share: a titled section of its items, and the badge
// on an item the workspace already has.
import type { ReactNode } from 'react';
import { Badge, Stack, Text, Title } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

/** A titled list of items, or the line that says it has none. */
export function Section({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <Stack gap={4}>
      <Title order={6}>{title}</Title>
      {children.length > 0 ? (
        children
      ) : (
        <Text size="sm" c="dimmed">
          {empty}
        </Text>
      )}
    </Stack>
  );
}

/** The badge on an item of the bundle that the workspace already has. */
export const InWorkspace = () => (
  <Badge size="sm" variant="light" color="yellow">
    {t('in your workspace')}
  </Badge>
);
