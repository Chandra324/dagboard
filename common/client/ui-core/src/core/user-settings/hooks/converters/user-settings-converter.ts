import type { UserSettingsJson } from '@microquant/contracts/shared/settings';

import type {
  ColorScheme,
  ExportReminderSettings,
  SpotlightResults,
  UserSettings,
} from '../../../types/UserSettings.ts';

export const toUserSettings = (
  userSettings: UserSettings
): UserSettingsJson => {
  const { colorScheme, displayKeyboardShortcuts, favoriteDashboards, ...rest } =
    userSettings;
  return {
    favourites: favoriteDashboards,
    siteAppearance: {
      // None until the user picks one, so the app keeps following the system's
      ...(colorScheme && { colorScheme }),
      displayKeyboardShortcuts: displayKeyboardShortcuts,
      styles: {
        ...rest,
      },
    },
  };
};

export const fromUserSettings = (
  userSettings: UserSettingsJson
): UserSettings => {
  const { favourites, siteAppearance } = userSettings;

  const { colorScheme, displayKeyboardShortcuts, styles } =
    siteAppearance || {};
  const exportReminder = toExportReminder(
    (styles as Record<string, unknown>)?.exportReminder
  );
  const { seenTips, tipsOff } = toTips(styles as Record<string, unknown>);
  const { workspaceLibrary, committedResults, gitRemote } = toWorkspaceFiles(
    styles as Record<string, unknown>
  );
  const favoriteBricks = toStrings(
    (styles as Record<string, unknown>)?.favoriteBricks
  );

  return {
    displayKeyboardShortcuts: displayKeyboardShortcuts || false,
    // Left out until the user picks one, so that saving another setting doesn't pick it for them
    ...(isColorScheme(colorScheme) && { colorScheme }),
    favoriteDashboards: favourites || [],
    // Left out until there's one, so settings saved before them load as they were
    ...(favoriteBricks.length > 0 && { favoriteBricks }),
    spotlightResults:
      ((styles as Record<string, unknown>)
        ?.spotlightResults as SpotlightResults) || 'global',
    functionPage: {
      runOnSave:
        ((
          (styles as Record<string, unknown>)?.functionPage as Record<
            string,
            unknown
          >
        )?.runOnSave as boolean) || false,
    },
    // Left out until there is one, so an edition without bundles saves none
    ...(exportReminder && { exportReminder }),
    // Left out until there's one, as is the reminder's state
    ...(seenTips.length > 0 && { seenTips }),
    ...(tipsOff && { tipsOff }),
    // Left out until set, as the tips' state is
    ...(workspaceLibrary !== '' && { workspaceLibrary }),
    ...(committedResults.length > 0 && { committedResults }),
    ...(gitRemote !== '' && { gitRemote }),
  };
};

const isColorScheme = (value: unknown): value is ColorScheme =>
  value === 'light' || value === 'dark';

// The export reminder's fields that have the right type
const toExportReminder = (
  value: unknown
): ExportReminderSettings | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  const { lastExport, firstSaveWarning } = value as Record<string, unknown>;
  return {
    ...(typeof lastExport === 'string' && { lastExport }),
    ...(typeof firstSaveWarning === 'string' && { firstSaveWarning }),
  };
};

// The strings of a list, or none
const toStrings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

// The first-use tips' state: the ids of the sets seen, and "Don't show tips"
const toTips = (
  styles: Record<string, unknown> | undefined
): { seenTips: string[]; tipsOff: boolean } => {
  const seenTips = styles?.seenTips;
  return {
    seenTips: Array.isArray(seenTips)
      ? seenTips.filter((set): set is string => typeof set === 'string')
      : [],
    tipsOff: styles?.tipsOff === true,
  };
};

// How the workspace's files are written: its library's name, the dagboards whose results
// are kept with them, and the repo it's pushed to
const toWorkspaceFiles = (
  styles: Record<string, unknown> | undefined
): { workspaceLibrary: string; committedResults: string[]; gitRemote: string } => {
  const { workspaceLibrary, committedResults, gitRemote } = styles ?? {};
  return {
    workspaceLibrary:
      typeof workspaceLibrary === 'string' ? workspaceLibrary : '',
    committedResults: Array.isArray(committedResults)
      ? committedResults.filter((id): id is string => typeof id === 'string')
      : [],
    gitRemote: typeof gitRemote === 'string' ? gitRemote : '',
  };
};
