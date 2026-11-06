import { t } from '@microquant/model/core/i18n/locale';
import React from 'react';
import { Anchor, Group, Space, Stack, Text, Title } from '@mantine/core';

import { useDefaultAppearance } from '../appearance/AppearanceProvider.tsx';
import MainLogo from '../layouts/main-layout/header/MainLogo.tsx';

/**
 * The About dialog: the logo, the edition's name, and the app's version and its third-party
 * licences, when the edition gives them.
 */
const AboutContent: React.FC<{ version?: string; licenses?: string }> = ({
  version,
  licenses,
}) => {
  const { branding } = useDefaultAppearance();
  return (
    <Stack mt={'xs'}>
      <Group justify="center">
        {/* A height of its own: the dialog is outside the shell, so the header's height that the
            logo takes by default is unset where the shell has no header, as in the app */}
        <MainLogo h={40} />
      </Group>
      <Group justify="center">
        <Title order={2}>{branding.name}</Title>
      </Group>
      {version && (
        <Group justify="center">
          <Text c="dimmed">{t('Version: {version}', { version })}</Text>
        </Group>
      )}
      {licenses && (
        <Group justify="center">
          <Anchor href={licenses} target="_blank" rel="noopener" size="sm">
            {t('Third-party licences')}
          </Anchor>
        </Group>
      )}
      <Space h="xl" />
    </Stack>
  );
};

export default AboutContent;
