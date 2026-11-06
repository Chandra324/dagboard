// The Settings dialog's own sections, after the edition's: Storage, for a backend with
// storage or bundles, Sources, for one with sources side by side, Environments, for one that pins
// the workspace's environment, Appearance, and Widgets, for a backend that installs widget packages
// where the edition shows it. Each saves a change at once, and is drawn as its groups with a rule
// between them, each control with one line of text under it, and Storage with a one-line intro
// first. Storage's groups are Workspace storage, where the workspace is kept, read and written,
// with its syncs, and the space the site uses; the places dagboards came from, a repo or folder;
// and, under Advanced, how the workspace's files name its library. The workspace's download is
// the edition's, such as a Privacy section's.
// Sources is Trusted sources, whose bricks and dagboards the workspace uses, and Environments the
// release of Python and its packages that the Logic Bricks run on. Your data and
// Data, Storage's earlier ids, open it (openSettings.ts).
import { Suspense, useMemo, useState } from 'react';
import {
  Box,
  Center,
  Collapse,
  Group,
  Input,
  Select,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import { originName, type BundleOrigin } from '@microquant/contracts/bundles';
import type { FunctionsMetadataJson } from '@microquant/contracts/shared/faasd';
import { storedLibraryBrick } from '@microquant/contracts/sources';
import { t } from '@microquant/model/core/i18n/locale';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import CustomSegmentedControl from '@microquant/ui-kit/core/custom/CustomSegmentedControl.tsx';
import { useQuery } from '@tanstack/react-query';

import { lazyPart } from '../common/lazy-part.tsx';
import useAllFunctions from '../../dashboards/hooks/useAllFunctions.ts';
import {
  useWidgetsStatus,
  WidgetsSettings,
} from '../../dashboards/widgets/installed/WidgetsSettings.tsx';
import {
  appearanceEditorWords,
  useAppearanceEditorStore,
} from '../appearance/appearance-editor.ts';
import { useDefaultAppearance } from '../appearance/AppearanceProvider.tsx';
import { useBackend } from '../backend/BackendProvider.tsx';
import {
  DRIVE_NAMES,
  originKey,
  shortCommit,
  sourceGroups,
} from '../bundles/sources/sources.ts';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import {
  useShellSlots,
  type SettingsSection,
} from '../layouts/main-layout/ShellSlots.tsx';
import {
  PythonEnvironment,
  useEnvironmentRelease,
  useHasEnvironment,
} from '../sources/EnvironmentUpdate.tsx';
import {
  TrustedSources,
  useAddedSources,
} from '../sources/SourcesSettings.tsx';
import {
  SPOTLIGHT_RESULTS,
  WORKSPACE_LIBRARY,
  type ColorScheme,
  type SpotlightResults,
} from '../types/UserSettings.ts';
import {
  storageLabel,
  WorkspaceStorage,
} from '../workspace-storage/StorageRows.tsx';
import { isSubmitEnter } from '../utils/keyboard.ts';
import { useStorageStatus } from '../workspace-storage/workspace-storage.ts';
import { useUserSettings } from './hooks/useUserSettings.ts';
import { useUserSettingsMutations } from './hooks/useUserSettingsSaver.ts';
import type { SharedSettingsSection } from './openSettings.ts';
import {
  CardButton,
  SectionIntro,
  SettingsGroup,
} from './SettingsParts.tsx';

/** The shared sections that the backend has, in their order. */
export function useSharedSettingsSections(): SettingsSection[] {
  const { bundles, storage, widgets, workspaceSources } = useBackend();
  const environment = useHasEnvironment();
  const { widgetsSettings = true } = useShellSlots();
  return useMemo(
    () => [
      // Only for a backend with what it shows
      ...(storage || bundles ? [STORAGE] : []),
      ...(workspaceSources ? [SOURCES] : []),
      ...(environment ? [ENVIRONMENTS] : []),
      APPEARANCE,
      // And Widgets only where the edition shows it
      ...(widgets && widgetsSettings ? [WIDGETS] : []),
    ],
    [storage, bundles, widgets, workspaceSources, environment, widgetsSettings]
  );
}

/** A shared section, whose id is one of the shared ids. */
interface SharedSection extends SettingsSection {
  id: SharedSettingsSection;
}

// ** Storage ** //

/** Where the workspace is kept, where the backend has storage. */
function useStorageSectionStatus(): string | undefined {
  const { data } = useStorageStatus();
  return data && storageLabel(data);
}

/**
 * The places the user imported dagboards from, for a backend with bundles and sources, each with
 * its dagboards and Update…, whose modal takes the dialog's place: a ruled group, shown once there
 * is one. A source added from a .zip by an earlier version of the app isn't updated: its row says
 * so. A workspace comes back from the repo or folder it's kept in, and a repo or folder comes in
 * through Sources, so Storage offers no import.
 */
function ImportedFrom() {
  const { bundles, sources } = useBackend();
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const { data: groups } = useQuery({
    queryKey: ['dagboard-sources'],
    queryFn: async () => sourceGroups(await bundles!.listSources()),
    enabled: bundles !== undefined && sources !== undefined,
  });

  if (!sources || groups === undefined || groups.length === 0) return null;
  return (
    <SettingsGroup>
      <Stack gap="xs" data-testid="sources">
        <Text size="sm" fw={500}>
          {t('Imported from')}
        </Text>
        {groups.map(({ origin, dagboards }) => (
          <Group
            key={originKey(origin)}
            justify="space-between"
            wrap="nowrap"
            data-testid="source"
          >
            <Box miw={0}>
              <Text size="sm">{originTitle(origin)}</Text>
              <Text size="xs" c="dimmed" truncate>
                {dagboards.join(', ')}
              </Text>
              {origin.kind === 'file' && (
                <Text size="xs" c="dimmed" data-testid="source-zip">
                  {t("A .zip can't be updated.")}
                </Text>
              )}
            </Box>
            {origin.kind !== 'file' && (
              <CardButton
                style={{ flexShrink: 0 }}
                onClick={() =>
                  setActiveOverlay({
                    type: 'updateSource',
                    origin,
                    dagboards,
                  })
                }
              >
                {t('Update…')}
              </CardButton>
            )}
          </Group>
        ))}
      </Stack>
    </SettingsGroup>
  );
}

/** Where a source came from, as its row names it: the repo at a ref and commit, a folder, or a .zip. */
function originTitle(origin: BundleOrigin): string {
  switch (origin.kind) {
    case 'git':
      return t('The repo {name} at {ref}, commit {commit}', {
        name: originName(origin),
        ref: origin.ref,
        commit: shortCommit(origin.commit),
      });
    case 'folder':
      return t('The folder {name}', { name: origin.name });
    case 'drive':
      return t('The folder {name} in {drive}', {
        name: origin.name,
        drive: DRIVE_NAMES[origin.drive],
      });
    case 'file':
      return origin.name;
  }
}

/** The app's libraries, read from their bricks' stored ids in the catalogue's list, `_root.lib/<library>/<module.path>`. */
function appLibraries(
  functions: FunctionsMetadataJson | undefined
): Set<string> {
  return new Set(
    Object.keys(functions?.items ?? {}).flatMap(
      (id) => storedLibraryBrick(id)?.library ?? []
    )
  );
}

/** Why `name` can't name the workspace's library, as the monoserver checks it, or undefined. */
function libraryNameError(
  name: string,
  libraries: Set<string>
): string | undefined {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    return t(
      'A library name starts with a letter or _, and has only letters, digits and _, with no spaces or accents.'
    );
  }
  if (libraries.has(name)) {
    return t("{name} is one of the app's libraries: pick another name.", {
      name,
    });
  }
  return undefined;
}

/**
 * Advanced, closed until the user opens it: the workspace's library name, as the user's settings
 * have it, which the field starts from.
 */
function Advanced() {
  const [opened, setOpened] = useState(false);
  const { data: library = WORKSPACE_LIBRARY } = useUserSettings(
    (s) => s.workspaceLibrary ?? WORKSPACE_LIBRARY
  );
  return (
    <Box>
      <UnstyledButton
        aria-expanded={opened}
        onClick={() => setOpened((was) => !was)}
        data-testid="storage-advanced"
      >
        <Group gap={4}>
          <CustomIconWrapper
            icon={opened ? 'tabler:chevron-down' : 'tabler:chevron-right'}
            size="sm"
          />
          <Text size="sm" fw={500}>
            {t('Advanced')}
          </Text>
        </Group>
      </UnstyledButton>
      <Collapse expanded={opened}>
        <Box mt="sm">
          {/* Starts again from the name saved, once it changes */}
          <LibraryNameInput key={library} library={library} />
        </Box>
      </Collapse>
    </Box>
  );
}

/**
 * The field, which saves the name as the user leaves it or presses Enter. A name that isn't a
 * Python identifier, or that names one of the app's libraries, says why under the field and saves
 * nothing. An empty name, or the default's, saves none, so the default applies.
 */
function LibraryNameInput({ library }: { library: string }) {
  const { data: functions } = useAllFunctions();
  const { setWorkspaceLibrary } = useUserSettingsMutations();
  const [name, setName] = useState(library);
  // The name last saved, so that leaving the field after Enter doesn't save it again
  const [saved, setSaved] = useState(library);
  const [error, setError] = useState<string>();

  const save = () => {
    const picked = name.trim() || WORKSPACE_LIBRARY;
    const refused =
      picked === WORKSPACE_LIBRARY
        ? undefined
        : libraryNameError(picked, appLibraries(functions));
    setError(refused);
    if (refused) return;
    setName(picked);
    if (picked !== saved) {
      setSaved(picked);
      setWorkspaceLibrary(picked === WORKSPACE_LIBRARY ? undefined : picked);
    }
  };

  return (
    <TextInput
      label={t('Library name')}
      description={t(
        "The folder of the Logic Bricks in the workspace's files, such as workspace/double.py."
      )}
      inputWrapperOrder={['label', 'description', 'input', 'error']}
      styles={{ wrapper: { maxWidth: 320 } }}
      value={name}
      error={error}
      spellCheck={false}
      autoComplete="off"
      data-testid="workspace-library"
      onChange={(event) => {
        setName(event.currentTarget.value);
        setError(undefined);
      }}
      onBlur={save}
      onKeyDown={(event) => {
        if (!isSubmitEnter(event)) return;
        // Not the form's submit
        event.preventDefault();
        save();
      }}
    />
  );
}

/**
 * Storage's parts, each a ruled group as the other sections' are: Workspace storage and the space
 * used, for a backend with storage, where dagboards were imported from, for one with bundles, and
 * Advanced.
 */
function Storage() {
  const { bundles, storage } = useBackend();
  return (
    <Stack gap={0}>
      <SectionIntro>{t('Where the workspace is kept and synced.')}</SectionIntro>
      {storage && <WorkspaceStorage />}
      {bundles && <ImportedFrom />}
      <SettingsGroup>
        <Advanced />
      </SettingsGroup>
    </Stack>
  );
}

const STORAGE: SharedSection = {
  id: 'storage',
  get label() {
    return t('Storage');
  },
  icon: 'tabler:database',
  useStatus: useStorageSectionStatus,
  Component: Storage,
};

// ** Sources ** //

/** How many sources the user added, once they're listed. */
function useSourcesStatus(): string | undefined {
  const added = useAddedSources();
  if (added === undefined) return undefined;
  return t(
    '{added, plural, =0 {None added} one {# source} other {# sources}}',
    { added }
  );
}

/** Trusted sources, a ruled group as the other sections' are. */
function Sources() {
  return (
    <Stack gap={0}>
      <TrustedSources />
    </Stack>
  );
}

const SOURCES: SharedSection = {
  id: 'sources',
  get label() {
    return t('Sources');
  },
  icon: 'tabler:folders',
  useStatus: useSourcesStatus,
  Component: Sources,
};

// ** Environments ** //

/** The environments the Logic Bricks run on: Python's, which the workspace pins. */
function Environments() {
  return (
    <Stack gap={0}>
      <PythonEnvironment />
    </Stack>
  );
}

const ENVIRONMENTS: SharedSection = {
  id: 'environments',
  get label() {
    return t('Environments');
  },
  icon: 'tabler:cpu',
  useStatus: useEnvironmentRelease,
  Component: Environments,
};

// ** Appearance ** //

/** What the theme follows: a scheme the user picked, or the system's. */
type Theme = ColorScheme | 'system';

const THEMES: { value: Theme; readonly label: string; icon: string }[] = [
  {
    value: 'light',
    get label() {
      return t('Light');
    },
    icon: 'tabler:sun',
  },
  {
    value: 'dark',
    get label() {
      return t('Dark');
    },
    icon: 'tabler:moon',
  },
  {
    value: 'system',
    get label() {
      return t('System');
    },
    icon: 'tabler:device-desktop',
  },
];

function useTheme(): Theme {
  const { data: colorScheme } = useUserSettings((s) => s.colorScheme);
  return colorScheme ?? 'system';
}

function useAppearanceStatus(): string {
  return t(
    'Theme: {theme, select, light {light} dark {dark} other {system}}',
    { theme: useTheme() }
  );
}

// No button to the appearance's editor, for an edition that doesn't say who can edit it
const useCannotEditAppearance = () => false;

const AppearanceEditor = lazyPart(() =>
  import('../appearance/AppearanceEditor.tsx').then((m) => ({
    default: m.AppearanceEditor,
  }))
);

// What the search's setting is called, where the edition's search words don't say, and its choices
// in plain words: the stored 'global' and 'contextual' were once Global and Contextual
const spotlightResultsLabel = () => t('Spotlight Results');
const spotlightResultLabel = (result: SpotlightResults) =>
  result === 'global' ? t('Everything') : t('What fits the page');

/**
 * The theme, the search's results, and the appearance's editor, where the user can edit it, which
 * opens in the section's place. Their labels and choices say what they do, with no line under
 * them. Keyboard shortcuts show only in the shortcuts dialog.
 */
function Appearance() {
  const editing = useAppearanceEditorStore((state) => state.editing);
  return editing ? (
    <Suspense fallback={null}>
      <AppearanceEditor />
    </Suspense>
  ) : (
    <AppearanceSettings />
  );
}

function AppearanceSettings() {
  const { useCanEditAppearance = useCannotEditAppearance, searchWords } =
    useShellSlots();
  const canEditAppearance = useCanEditAppearance();
  const theme = useTheme();
  const { data: userSettings } = useUserSettings();
  const { setColorScheme, setSpotlightResults } = useUserSettingsMutations();
  const { spotlightResults = 'global' } = userSettings || {};

  return (
    <Stack gap={0}>
      <SettingsGroup>
        <Input.Wrapper label={t('Theme')} data-testid="theme">
          <Box mt={6}>
            <CustomSegmentedControl
              value={theme}
              onChange={(value) => {
                const picked = value as Theme;
                if (picked !== theme) {
                  setColorScheme(picked === 'system' ? undefined : picked);
                }
              }}
              data={THEMES.map(({ value, label, icon }) => ({
                label: (
                  <Center>
                    <CustomIconWrapper icon={icon} />
                    <Box ml={10} fw={400}>
                      {label}
                    </Box>
                  </Center>
                ),
                value,
              }))}
            />
          </Box>
        </Input.Wrapper>
      </SettingsGroup>
      <SettingsGroup>
        <Select
          label={searchWords?.resultsLabel ?? spotlightResultsLabel()}
          data={SPOTLIGHT_RESULTS.map((result) => ({
            value: result,
            label: spotlightResultLabel(result),
          }))}
          value={spotlightResults}
          allowDeselect={false}
          onChange={(value) => {
            if (value && value !== spotlightResults) {
              setSpotlightResults(value as SpotlightResults);
            }
          }}
          styles={{ wrapper: { maxWidth: 320 } }}
          data-testid="search-results"
        />
      </SettingsGroup>
      {/* Only for a user who can edit the appearance, whose editor takes the section's place */}
      {canEditAppearance && <EditAppearance />}
    </Stack>
  );
}

/** The button to the appearance's editor, named after what it edits. */
function EditAppearance() {
  const { fields } = useDefaultAppearance();
  const { label, description } = appearanceEditorWords(fields);
  return (
    <SettingsGroup>
      <Input.Wrapper
        label={label}
        description={description}
        inputWrapperOrder={['label', 'description', 'input']}
      >
        <Box mt="xs">
          <CardButton
            onClick={() => useAppearanceEditorStore.setState({ editing: true })}
          >
            {t('Customize')}
          </CardButton>
        </Box>
      </Input.Wrapper>
    </SettingsGroup>
  );
}

const APPEARANCE: SharedSection = {
  id: 'appearance',
  get label() {
    return t('Appearance');
  },
  icon: 'tabler:palette',
  useStatus: useAppearanceStatus,
  Component: Appearance,
};

// ** Widgets ** //

/**
 * The outside widget packages installed, for a backend that installs them, where the edition
 * shows it (ShellSlots' widgetsSettings).
 */
const WIDGETS: SharedSection = {
  id: 'widgets',
  get label() {
    return t('Widgets');
  },
  icon: 'tabler:puzzle',
  useStatus: useWidgetsStatus,
  Component: WidgetsSettings,
};
