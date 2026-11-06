import { t } from '@microquant/model/core/i18n/locale';
import { Center, Group, List, rem, Stack, Text, Title } from '@mantine/core';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { bucketLabel, displayRef } from '@microquant/contracts/names';

import useAppRouter from '../../core/hooks/useAppRouter.tsx';
import { useShellSlotsIfAny } from '../../core/layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../../core/tenant/TenantProvider.tsx';

/**
 * The reasons for an edition that names no bucket, such as the single-user app: the name,
 * the source the dagboard is kept in, or the browser it was made in.
 */
const sharedReasons = (): string[] => [
  t('The name is wrong, or the dagboard was renamed or deleted'),
  t("It's kept in a source that was removed or isn't connected"),
  t("It was made in another browser, whose dagboards aren't here"),
];

/**
 * The dagboard as people read it: `prices` for the user's own, and `acme/shared/prices` for an
 * org's, or the parts given when one is missing.
 */
export function useDagboardName(
  org?: string,
  bucket?: string,
  dashboardId?: string
): string {
  const scope = useScope();
  return bucket !== undefined && dashboardId !== undefined
    ? displayRef({
        kind: 'dagboard',
        org: org || scope.org,
        bucket,
        name: dashboardId,
      }).text
    : `${bucket !== undefined ? bucketLabel(bucket) : `${undefined}`} / ${
        dashboardId !== undefined ? `${dashboardId}` : `${undefined}`
      }`;
}

export const NoDagboardFound = ({
  org,
  bucket,
  dashboardId,
  containerHeight = '100%',
  withBackButton = false,
}: {
  org?: string;
  bucket?: string;
  dashboardId?: string;
  containerHeight?: string;
  withBackButton?: boolean;
}) => {
  // ** global state ** //
  const { push } = useAppRouter();
  const scope = useScope();
  const { dagboardNotFoundReasons = sharedReasons } = useShellSlotsIfAny();

  // ** local state ** //

  // ** local vars ** //
  const named = useDagboardName(org, bucket, dashboardId);
  const reasons = dagboardNotFoundReasons({
    bucket,
    name: dashboardId,
    privateBucket: scope.privateBucket,
  });

  // ** handlers ** //
  return (
    <Center h={containerHeight}>
      <Stack align="center">
        {/* The status is decoration: the heading names the problem */}
        <Text fz={rem(100)} fw={700} lh={1} c="red" aria-hidden>
          404
        </Text>

        <Title order={2}>{t('{name} not found', { name: named })}</Title>

        <Text c="dimmed" size="sm" fw="bold">
          {t('Possible reasons:')}
        </Text>
        <List>
          {reasons.map((reason) => (
            <List.Item key={reason}>
              <Text c="dimmed" size="sm">
                {reason}
              </Text>
            </List.Item>
          ))}
        </List>

        {withBackButton && (
          <Group justify="center">
            <CustomButton
              onClick={() => push(scope.links.home(scope.rootOrg))}
              leftSection={<CustomIconWrapper icon="tabler:arrow-back-up" />}
            >
              {t('Go home')}
            </CustomButton>
            <CustomButton
              variant="default"
              onClick={() => push(scope.links.dashboards())}
              leftSection={<CustomIconWrapper icon="tabler:layout-dashboard" />}
            >
              {t('Your dagboards')}
            </CustomButton>
          </Group>
        )}
      </Stack>
    </Center>
  );
};
