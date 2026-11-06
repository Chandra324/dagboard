// The badge on what comes later: Learn more's Pro & Enterprise, and the tiers and add-ons
// that its page says are coming, in the theme's amber, as Link AI marks what comes later.
import { t } from '@microquant/model/core/i18n/locale';
import { Badge } from '@mantine/core';

export function UpcomingBadge({ label = t('Upcoming') }: { label?: string }) {
  return (
    <Badge component="span" size="xs" radius="xl" fw={500} bg="var(--app-amber-light)" c="var(--app-amber-text)" style={{ flexShrink: 0 }}>
      {label}
    </Badge>
  );
}
