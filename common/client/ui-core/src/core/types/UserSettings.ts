export const SPOTLIGHT_RESULTS = ['global', 'contextual'] as const;
export type SpotlightResults = (typeof SPOTLIGHT_RESULTS)[number];

/**
 * The export reminder's state, for an edition whose backend has bundles: the last
 * export, which Data shows, and the warning on the first save, which took the place
 * of the reminder's line. The times are ISO 8601 strings. A type, not an interface, so it's a JSON
 * object, as the settings' styles are.
 */
export type ExportReminderSettings = {
  /** When the last workspace export was asked for, recorded once its download started. */
  lastExport?: string;
  /** When the warning on the first save of a dagboard showed, in this browser or another tab. */
  firstSaveWarning?: string;
};

export type ColorScheme = 'light' | 'dark';

export interface UserSettings {
  /** Only while the user has picked Light or Dark. Until then, and after System, the app follows the system's. */
  colorScheme?: ColorScheme;
  displayKeyboardShortcuts: boolean;
  favoriteDashboards: string[];
  /**
   * The starred bricks, by their ids, such as `_private/times21`, which the single-user
   * sidebar lists with the starred dagboards. Only once there's one.
   */
  favoriteBricks?: string[];
  spotlightResults: SpotlightResults;
  /**
   * Run on Save, no longer set or used: a save runs the brick when it hasn't been run. Still
   * read, so stored settings and the API don't change.
   */
  functionPage: {
    runOnSave: boolean;
  };
  /** Only once the first save's warning has shown or a workspace was exported. */
  exportReminder?: ExportReminderSettings;
  /** The first-use tips' sets the user has seen, by id. Only once there's one. */
  seenTips?: string[];
  /** "Don't show tips". Only once it's picked. */
  tipsOff?: boolean;
  /**
   * The name of the workspace's library in its files: the folder its bricks are kept in.
   * Dagboard files name them by their module path alone. Only once the user picks one
   * other than the default, WORKSPACE_LIBRARY.
   */
  workspaceLibrary?: string;
  /**
   * The ids of the dagboards whose last results are kept with them in the workspace's files,
   * which the user turns on for each, since results may hold private data. Only once
   * there's one.
   */
  committedResults?: string[];
  /**
   * The URL of the repo on GitHub or GitLab that the user pushes the workspace to, as they
   * gave it, such as https://github.com/ada/dagboards: the workspace's README links to it, to open
   * its dagboards in the app. Only once entered.
   */
  gitRemote?: string;
}

/**
 * The workspace's library name when the user picks none. As @microquant/contracts/dgb's,
 * written out, since studio, which loads ui-core, doesn't load that entry.
 */
export const WORKSPACE_LIBRARY = 'workspace';
