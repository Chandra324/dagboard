import { t } from '@microquant/model/core/i18n/locale';
import { Center, Container, Group, Stack, Text, Title } from '@mantine/core';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import type { ErrorComponentProps } from '@tanstack/react-router';

import useAppRouter from '../hooks/useAppRouter.tsx';
import { useScope } from '../tenant/TenantProvider.tsx';
import { isPageError } from '../types/PageError.ts';

export default function ErrorPage({ error }: Partial<ErrorComponentProps>) {
  // global state
  const { push } = useAppRouter();
  const scope = useScope();

  // local vars
  const errorMsg = isPageError(error)
    ? error.message
    : t('Something went wrong. Reload the page, or contact support if it continues.');

  return (
    <Container
      h="100vh"
      style={{ display: 'flex', justifyContent: 'center', paddingTop: '10%' }}
    >
      <Stack>
        <Group justify="center">
          <Center>
            <CustomIcon
              icon="tabler:alert-circle"
              style={{ fontSize: '6.4rem' }}
            />
          </Center>
        </Group>
        <Group justify="center">
          <Title>{t('Something went wrong')}</Title>
        </Group>
        <Group justify="center">
          <Text c="dimmed" size="lg" ta="center">
            {errorMsg}
          </Text>
        </Group>
        <Group justify="center">
          <CustomButton onClick={() => push(scope.links.home(scope.rootOrg))}>
            {t('Go home')}
          </CustomButton>
        </Group>
      </Stack>
    </Container>
  );
}
