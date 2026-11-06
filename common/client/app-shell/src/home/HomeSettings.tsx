// Settings → Home, the app's section of ui-core's Settings dialog: the start page, how many
// recent dagboards and bricks the sidebar lists and how it lists them with the favorites, and
// whether the samples show, in three groups. Each change applies at once, and this browser keeps
// it (settings.ts).
import { Checkbox, Flex, NativeSelect, Radio, Stack } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';
import type { SettingsSection } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { SettingsGroup } from '@microquant/ui-core/core/user-settings/SettingsParts.tsx';
import { saveHomeSettings, useHomeSettings, type HomeSettings, type SidebarLists, type StartPage } from './settings.ts';

// The choices, in the chosen language
const startPages = (): { value: StartPage; label: string }[] => [
  { value: 'welcome', label: t('Welcome') },
  { value: 'all', label: t('All dagboards') },
  { value: 'recent', label: t('Recent dagboards') },
];

const recentShown = () => [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '0', label: t('None') },
];

const sidebarLists = (): { value: SidebarLists; label: string }[] => [
  { value: 'mixed', label: t('Mixed') },
  { value: 'favorites', label: t('Favorites only') },
  { value: 'recent', label: t('Recent only') },
  { value: 'separate', label: t('Both') },
];

function HomeSettingsForm() {
  const settings = useHomeSettings();

  return (
    <Stack gap={0}>
      <SettingsGroup>
        <Radio.Group
          label={t('Start page')}
          value={settings.startPage}
          onChange={(value) => saveHomeSettings({ startPage: value as StartPage })}
        >
          <Stack gap="sm" mt="xs">
            {startPages().map(({ value, label }) => (
              <Radio key={value} value={value} label={label} />
            ))}
          </Stack>
        </Radio.Group>
      </SettingsGroup>
      <SettingsGroup>
        <Flex align="flex-start" wrap="wrap" rowGap="md" columnGap={40}>
          <NativeSelect
            label={t('Recent in sidebar')}
            description={t('Dagboards and bricks opened last')}
            data={recentShown()}
            value={String(settings.recentShown)}
            onChange={(event) => saveHomeSettings({ recentShown: Number(event.currentTarget.value) as HomeSettings['recentShown'] })}
            w={{ base: '100%', xs: 300 }}
          />
          <NativeSelect
            label={t('Sidebar lists')}
            description={t('Mixed lists favorites first, then recent ones')}
            data={sidebarLists()}
            value={settings.sidebarLists}
            onChange={(event) => saveHomeSettings({ sidebarLists: event.currentTarget.value as SidebarLists })}
            w={{ base: '100%', xs: 300 }}
          />
        </Flex>
      </SettingsGroup>
      <SettingsGroup>
        <Checkbox
          label={t('Show samples')}
          description={t('Closing them on the home turns this off.')}
          checked={settings.showSamples}
          onChange={(event) => saveHomeSettings({ showSamples: event.currentTarget.checked })}
        />
      </SettingsGroup>
    </Stack>
  );
}

/** The start page, as the list says it: "Start page: All dagboards". */
function useHomeStatus(): string {
  const { startPage } = useHomeSettings();
  return t('Start page: {page}', { page: startPages().find(({ value }) => value === startPage)!.label });
}

export const HOME_SETTINGS: SettingsSection = {
  id: 'home',
  get label() {
    return t('Home');
  },
  icon: 'tabler:home',
  useStatus: useHomeStatus,
  Component: HomeSettingsForm,
};
