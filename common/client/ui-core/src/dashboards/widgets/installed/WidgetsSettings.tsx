// The Settings dialog's Widgets section, for a backend that installs widget packages: its intro,
// Install from npm, the packages installed, each with Remove, and the sources packages may come
// from over the network, which it calls package registries, so that "sources" means Data's alone,
// with the publishers they may come from. A package is installed only from a source, never from a
// file the user picks. Install from npm and the sources appear where the backend has sources, and
// the publishers where it keeps them. A backend that hides the sources installs none, and still
// lists the packages installed. A backend whose sources and publishers the user can't change, as
// an org's whose admins keep them, lists them with no Add, Allow or Remove. The edition's part,
// from its shell slot, is in `useWidgetSources`, and each part is described in its own module.
// Its intro and groups are drawn's.
import { Stack } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import { useBackend } from '../../../core/backend/BackendProvider.tsx';
import { SettingsGroup } from '../../../core/user-settings/SettingsParts.tsx';
import { InstallFromNpm } from './install/InstallFromNpm.tsx';
import { useInstalledWidgets } from './installedWidgets.tsx';
import { InstalledPackages } from './package/InstalledPackages.tsx';
import { Publishers } from './publishers/Publishers.tsx';
import { PackageSources } from './sources/PackageSources.tsx';
import { useWidgetSources } from './useWidgetSources.ts';
import { WidgetsIntro } from './WidgetsIntro.tsx';

/** The section's line in the list: how many packages are installed. */
export function useWidgetsStatus(): string | undefined {
  const { data } = useInstalledWidgets();
  if (data === undefined) return undefined;
  return t('{count, plural, =0 {None installed} other {# installed}}', {
    count: data.length,
  });
}

/** The packages installed, and Install from npm and the sources, where the user chooses them. */
export function WidgetsSettings() {
  const { widgets } = useBackend();
  const { words } = useWidgetSources();
  const { data: installed = [], isPending } = useInstalledWidgets();
  return (
    <Stack gap={0}>
      <WidgetsIntro
        sources={widgets?.sources}
        publishers={widgets?.publishers}
        words={words}
      />
      {widgets?.sources && (
        <SettingsGroup>
          <InstallFromNpm />
        </SettingsGroup>
      )}
      <SettingsGroup>
        <InstalledPackages installed={installed} isPending={isPending} />
      </SettingsGroup>
      {widgets?.sources && (
        <SettingsGroup>
          <PackageSources />
        </SettingsGroup>
      )}
      {widgets?.publishers && (
        <SettingsGroup>
          <Publishers />
        </SettingsGroup>
      )}
    </Stack>
  );
}
