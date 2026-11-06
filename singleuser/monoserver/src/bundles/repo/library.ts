// The workspace's library, which names its package and its bricks in the dagboards' files: the
// names it may have, the `pyproject.toml` that names it, and the user's settings, which keep it in
// the app.

import { WORKSPACE_LIBRARY } from '@microquant/contracts/dgb';
import { pyprojectText, readPyproject as layoutPyproject, withLibraryName, type PyprojectLibrary } from '@microquant/contracts/repo-layout';
import type { UserSettings } from '@microquant/contracts/shared/settings';
import { layoutError } from './encoding.ts';

export { pyprojectText, withLibraryName, WORKSPACE_LIBRARY };

/**
 * Whether `name` can name the workspace's library: a Python identifier in ASCII, its package's
 * name, which is none of the app's libraries, whose bricks a dagboard file would then confuse.
 */
export function isLibraryName(name: string, appLibraries: Iterable<string> = []): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && ![...appLibraries].includes(name);
}

/**
 * The library a `pyproject.toml` names: `[tool.bricks]`'s `name`, with `browser-exclude`'s module
 * paths and its declared `packages` (@microquant/contracts/repo-layout). Throws INVALID_ARGUMENT
 * for one without a name.
 */
export function readPyproject(text: string): PyprojectLibrary {
  return layoutError(() => layoutPyproject(text));
}

/** The settings' styles that the repo keeps elsewhere: the workspace's library, in pyproject.toml. */
export const LIBRARY_STYLE = 'workspaceLibrary';

/** The library the user's settings name for the workspace, when it's one: else the default, `workspace`. */
export function libraryOf(userSettings: UserSettings | undefined, appLibraries: Iterable<string> = []): string {
  const name = userSettings?.siteAppearance?.styles?.[LIBRARY_STYLE];
  return typeof name === 'string' && isLibraryName(name, appLibraries) ? name : WORKSPACE_LIBRARY;
}
