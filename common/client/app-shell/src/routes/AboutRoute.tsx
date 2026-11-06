// About the edition, at /about, which Learn more opens in place of its dialog: the logo, the
// edition's version, what it is, where it runs, as its `learnMore` slot says, and who makes
// it, with the shell's own pages of keyboard shortcuts and third-party licences, and at its foot, of
// microQuant's legal documents for the edition, the host's pages where the edition's `sitePages` names
// them. It loads lazily, so the home stays light.
import { t } from '@microquant/model/core/i18n/locale';
import { Anchor, Group, List, Stack, Text } from '@mantine/core';
import { useDefaultAppearance } from '@microquant/ui-core/core/appearance/AppearanceProvider.tsx';
import MainLogo from '@microquant/ui-core/core/layouts/main-layout/header/MainLogo.tsx';
import { useShellSlots } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { Link } from '@tanstack/react-router';
import { legalLink } from '../page-links.ts';
import { AppPage } from './AppPage.tsx';

export default function AboutRoute() {
  const { branding } = useDefaultAppearance();
  const { version, learnMore, sitePages } = useShellSlots();
  const legal = learnMore?.legal ?? [];
  return (
    <AppPage id="about-title" title={t('About {edition}', { edition: branding.name })}>
      <Group gap={16} wrap="wrap">
        <MainLogo />
        {version && (
          <Text c="dimmed" data-testid="about-version">
            {t('Version {version}', { version })}
          </Text>
        )}
      </Group>
      <Stack gap={12}>
        <Text>
          {t(
            '{edition} builds data apps from bricks. Input Bricks feed Python Logic Bricks, whose results show in Viz Bricks, and a dagboard wires them together and computes again as you change its inputs.',
            { edition: branding.name },
          )}
        </Text>
        {learnMore?.about !== undefined && <Text>{learnMore.about}</Text>}
        <Text>{t('{edition} is made by microQuant.', { edition: branding.name })}</Text>
      </Stack>
      <List spacing={6}>
        <List.Item>
          <Anchor component={Link} to="/shortcuts">
            {t('Keyboard shortcuts')}
          </Anchor>
        </List.Item>
        <List.Item>
          <Anchor component={Link} to="/licences">
            {t('Third-party licences')}
          </Anchor>
        </List.Item>
      </List>
      {legal.length > 0 && (
        <Group component="nav" aria-label={t('Legal')} gap={16}>
          {legal.map(({ path, title }) => (
            <Anchor key={path} component={Link} {...legalLink(sitePages, path)} fz={14} c="dimmed">
              {title}
            </Anchor>
          ))}
        </Group>
      )}
    </AppPage>
  );
}
