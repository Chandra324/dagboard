// The settings files, in `.dagboard/settings/` as format 1 has them, but with each favourite a
// dagboard's ref and without the workspace's library, which pyproject.toml names; and what else the
// user's settings say about the repo: the dagboards whose results are kept with them, and the repo
// the workspace is pushed to.

import { clone, toJson, type JsonValue } from '@bufbuild/protobuf';
import { hostedRepo, type HostedRepo } from '@microquant/contracts/bundles';
import { refOfText, refText } from '@microquant/contracts/names';
import { AppearanceSchema, UserSettingsSchema, type Appearance, type UserSettings } from '@microquant/contracts/shared/settings';
import { isObject } from '../../json.ts';
import { canonicalJson, parseJson } from '../files.ts';
import { checkId, readMessage } from './encoding.ts';
import { LIBRARY_STYLE } from './library.ts';
import { REPO_APPEARANCE, REPO_USER_SETTINGS } from './paths.ts';

/** A setting's file, as format 1 has it, in `.dagboard/settings/`. The user's settings leave out the workspace's library, which pyproject.toml names. */
export function settingFile(part: { kind: 'user'; id: string; userSettings: UserSettings } | { kind: 'appearance'; id: string; appearance: Appearance }): { path: string; bytes: Uint8Array } {
  checkId(part.id, 'the repo');
  return part.kind === 'user'
    ? { path: REPO_USER_SETTINGS, bytes: canonicalJson({ id: part.id, userSettings: toJson(UserSettingsSchema, withFavouriteRefs(withoutLibrary(part.userSettings))) }) }
    : { path: REPO_APPEARANCE, bytes: canonicalJson({ id: part.id, appearance: toJson(AppearanceSchema, part.appearance) }) };
}

/** The setting in one of `.dagboard/settings/`'s files. Throws INVALID_ARGUMENT for one that isn't. */
export function readSettingFile(path: string, bytes: Uint8Array): { kind: 'user'; id: string; userSettings: UserSettings } | { kind: 'appearance'; id: string; appearance: Appearance } {
  const json = parseJson(path, bytes);
  const id = isObject(json) && typeof json.id === 'string' ? json.id : '';
  checkId(id, path);
  if (path === REPO_USER_SETTINGS) {
    const userSettings = readMessage(UserSettingsSchema, (json as Record<string, JsonValue>).userSettings, `${path}: userSettings`);
    return { kind: 'user', id, userSettings: withoutLibrary(withFavouriteKeys(userSettings)) };
  }
  return { kind: 'appearance', id, appearance: readMessage(AppearanceSchema, (json as Record<string, JsonValue>).appearance, `${path}: appearance`) };
}

/** The dagboards whose results the user's settings keep with them, by id. */
export function committedResults(userSettings: UserSettings | undefined): Set<string> {
  const ids = userSettings?.siteAppearance?.styles?.committedResults;
  return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
}

/** The settings' style that keeps the URL of the repo the user pushes the workspace to. */
const REMOTE_STYLE = 'gitRemote';

/** The repo on GitHub or GitLab that the user's settings name for the workspace, or undefined when they name none. */
export function remoteOf(userSettings: UserSettings | undefined): HostedRepo | undefined {
  const remote = userSettings?.siteAppearance?.styles?.[REMOTE_STYLE];
  return typeof remote === 'string' ? hostedRepo(remote) : undefined;
}

// The user's settings without the workspace's library
function withoutLibrary(userSettings: UserSettings): UserSettings {
  if (!Object.hasOwn(userSettings.siteAppearance?.styles ?? {}, LIBRARY_STYLE)) {
    return userSettings;
  }
  const result = clone(UserSettingsSchema, userSettings);
  delete result.siteAppearance!.styles![LIBRARY_STYLE];
  return result;
}

// The key ui-core keeps a favourite dagboard under, `dashboard:<org>.<bucket>.<id>`, and the one
// files name it by from format 3 on, `dagboard:<ref>`, with the ref people see
const FAVOURITE_KEY = /^dashboard:([^.]+)\.([^.]+)\.(.+)$/s;
const FAVOURITE_REF = 'dagboard:';

// The user's settings with each favourite as files name it: `dagboard:<title>` for one of the
// user's own, which ui-core keeps as `dashboard:_root._private.<title>`
function withFavouriteRefs(userSettings: UserSettings): UserSettings {
  return withFavourites(userSettings, (favourite) => {
    const [, org, bucket, name] = FAVOURITE_KEY.exec(favourite) ?? [];
    return org === undefined ? favourite : `${FAVOURITE_REF}${refText({ kind: 'dagboard', org, bucket: bucket!, name: name! })}`;
  });
}

// The user's settings with each favourite as ui-core keeps it, from either form
function withFavouriteKeys(userSettings: UserSettings): UserSettings {
  return withFavourites(userSettings, (favourite) => {
    if (!favourite.startsWith(FAVOURITE_REF)) {
      return favourite;
    }
    try {
      const { org, bucket, name } = refOfText(favourite.slice(FAVOURITE_REF.length), 'dagboard');
      return `dashboard:${org}.${bucket}.${name}`;
    } catch {
      return favourite;
    }
  });
}

// The user's settings with each favourite mapped, or the same settings when none changes
function withFavourites(userSettings: UserSettings, map: (favourite: string) => string): UserSettings {
  const favourites = userSettings.favourites.map(map);
  if (favourites.every((favourite, i) => favourite === userSettings.favourites[i])) {
    return userSettings;
  }
  const result = clone(UserSettingsSchema, userSettings);
  result.favourites = favourites;
  return result;
}
