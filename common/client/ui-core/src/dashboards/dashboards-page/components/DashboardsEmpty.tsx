import { t } from '@microquant/model/core/i18n/locale';
import { Button, Group, Stack, Text, Title } from '@mantine/core';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { Link } from '@tanstack/react-router';

import { useShellSlotsIfAny } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../../../core/tenant/TenantProvider.tsx';

/**
 * What the dagboard list says when it shows none: with no dagboards yet, that there are
 * none and where to start, Home and the edition's samples; with dagboards that the search or the
 * tags picked leave out, that none matches, and Clear, which shows them all again.
 */
export function DashboardsEmpty({
  dagboards,
  onClear,
}: {
  /** How many dagboards the workspace has. */
  dagboards: number;
  /** Clears the search and the tags picked. */
  onClear: () => void;
}) {
  const scope = useScope();
  const { home } = useShellSlotsIfAny();

  const gallery = home?.samples?.gallery;

  return (
    <Stack align="center" gap="xs" py="xl" px="sm" ta="center" data-testid="dagboards-empty">
      {dagboards === 0 ? (
        <>
          <Title order={2} size="h4">
            {t('No dagboards yet')}
          </Title>
          <Text size="sm" c="dimmed">
            {t('Make one from Home, or start from a sample.')}
          </Text>
          <Group justify="center" gap="xs" mt="xs">
            <Button
              component={Link}
              to={scope.links.home(scope.rootOrg)}
              size="xs"
              leftSection={<CustomIconWrapper icon="tabler:home" size="sm" />}
            >
              {t('Go home')}
            </Button>
            {gallery && (
              <Button
                component={Link}
                {...gallery}
                size="xs"
                variant="default"
                leftSection={<CustomIconWrapper icon="tabler:layout-grid" size="sm" />}
              >
                {t('See the samples')}
              </Button>
            )}
          </Group>
        </>
      ) : (
        <>
          <Title order={2} size="h4">
            {t('No dagboard matches')}
          </Title>
          <Text size="sm" c="dimmed">
            {t('None of your dagboards matches the search or the tags picked.')}
          </Text>
          <Button
            size="xs"
            variant="default"
            mt="xs"
            leftSection={<CustomIconWrapper icon="tabler:filter-off" size="sm" />}
            onClick={onClear}
          >
            {t('Clear the search and tags')}
          </Button>
        </>
      )}
    </Stack>
  );
}
