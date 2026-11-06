// The app's icons: every icon name that common/ and singleuser/ write as a string
// literal, outside tests and mocks, taken from the icon sets the app installs (@iconify-json/<set>)
// into src/icons/subset.json, which the app draws offline (src/icons/). Run it after changing an
// icon name in the code: npm run icons --workspace @microquant/app. test/icon-subset.test.ts fails
// when the file is stale.
//
// A name fails the script when its set isn't installed, when the set lacks it, or when the set's
// licence isn't one of LICENSES, the licences the edition may ship (vite/allowed-licenses.ts).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IconifyJSON } from '@iconify/react/offline';
import { allowedLicense, LICENSES } from './allowed-licenses.ts';

/** The repo root, and the folders whose code the app ships. */
export const ROOT = resolve(fileURLToPath(new URL('../../../..', import.meta.url)));
const SOURCES = ['common', 'singleuser'];

/** Where the subset goes. */
export const SUBSET = fileURLToPath(new URL('../src/icons/subset.json', import.meta.url));

/** The folders and files that hold no shipped code: tests, mocks, spikes, and the build's, the browser runs' and the browser tests' own. */
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'test', 'tests', '__tests__', 'mocks', '__mocks__', 'spikes', 'vite', 'browser', 'e2e']);
const SKIPPED_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
const CODE_FILE = /\.[cm]?[jt]sx?$/;

// A quoted prefix:name, as Iconify names icons, or tabler-name, as some of the code writes Tabler's.
// Backticks don't count, since comments quote names with them.
const COLON_NAME = /(['"])([a-z0-9]+(?:-[a-z0-9]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)\1/g;
const TABLER_DASH_NAME = /(['"])tabler-([a-z0-9]+(?:-[a-z0-9]+)*)\1/g;

/** An icon that the code names, and the first file that names it. */
interface UsedIcon {
  prefix: string;
  name: string;
  file: string;
}

/** The files under `folder` whose code the app may ship. */
function codeFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : codeFiles(path);
    return CODE_FILE.test(entry.name) && !SKIPPED_FILE.test(entry.name) ? [path] : [];
  });
}

/**
 * The icons that the code under `root`'s `sources` names in quotes, sorted. A `prefix:name` counts
 * when `prefix` is one of Iconify's sets (`prefixes`), so that `node:fs` doesn't.
 */
export function usedIcons(root: string, prefixes: ReadonlySet<string>, sources = SOURCES): UsedIcon[] {
  const used = new Map<string, UsedIcon>();
  const add = (prefix: string, name: string, path: string) => {
    const key = `${prefix}:${name}`;
    if (!used.has(key)) used.set(key, { prefix, name, file: relative(root, path).split(sep).join('/') });
  };
  for (const path of sources.flatMap((source) => codeFiles(join(root, source)))) {
    const code = readFileSync(path, 'utf8');
    for (const [, , prefix, name] of code.matchAll(COLON_NAME)) {
      if (prefixes.has(prefix!)) add(prefix!, name!, path);
    }
    for (const [, , name] of code.matchAll(TABLER_DASH_NAME)) add('tabler', name!, path);
  }
  return [...used.values()].sort((a, b) => `${a.prefix}:${a.name}`.localeCompare(`${b.prefix}:${b.name}`));
}

/** An installed icon set: its icons and its info, with its licence. */
export type IconSet = IconifyJSON & Required<Pick<IconifyJSON, 'info'>>;

// The set's defaults for its icons' boxes, which the subset keeps
const SET_DEFAULTS = ['left', 'top', 'width', 'height'] as const;

type Alias = NonNullable<IconifyJSON['aliases']>[string];

/**
 * The subset of the sets that holds the used icons, one set each, with their aliases' parents.
 * `loadSet` gives an installed set, or undefined. Throws on a set that isn't installed, an icon that
 * its set lacks, or a set's licence that LICENSES doesn't list.
 */
export function subset(used: UsedIcon[], loadSet: (prefix: string) => IconSet | undefined): IconSet[] {
  const problems: string[] = [];
  const sets = new Map<string, IconSet>();
  for (const { prefix, name, file } of used) {
    const set = loadSet(prefix);
    if (set === undefined) {
      problems.push(`${prefix}:${name} (${file}): the app doesn't install @iconify-json/${prefix}`);
      continue;
    }
    let picked = sets.get(prefix);
    if (picked === undefined) {
      const spdx = set.info.license.spdx;
      if (spdx === undefined || allowedLicense(spdx) !== true) {
        problems.push(`${prefix}:${name} (${file}): ${set.info.name} is under ${set.info.license.title}, which isn't one of ${LICENSES.join(', ')}`);
        continue;
      }
      picked = { prefix, info: set.info, icons: {} };
      for (const key of SET_DEFAULTS) {
        if (set[key] !== undefined) Object.assign(picked, { [key]: set[key] });
      }
      sets.set(prefix, picked);
    }
    // An alias draws its parent, which may be an alias too
    let current: string | undefined = name;
    while (current !== undefined && picked.icons[current] === undefined && picked.aliases?.[current] === undefined) {
      const icon = set.icons[current];
      const alias: Alias | undefined = set.aliases?.[current];
      if (icon !== undefined) {
        picked.icons[current] = icon;
        current = undefined;
      } else if (alias !== undefined) {
        picked.aliases = { ...picked.aliases, [current]: alias };
        current = alias.parent;
      } else {
        problems.push(`${prefix}:${current} (${file}): ${set.info.name} has no such icon`);
        current = undefined;
      }
    }
  }
  if (problems.length > 0) throw new Error(`The app's icons:\n${problems.join('\n')}`);
  return [...sets.values()].sort((a, b) => a.prefix.localeCompare(b.prefix));
}

const require = createRequire(import.meta.url);
const readJson = (path: string): unknown => JSON.parse(readFileSync(require.resolve(path), 'utf8'));

/** Iconify's sets, by prefix: the names that count as icons. */
export const iconifyPrefixes = (): Set<string> => new Set(Object.keys(readJson('@iconify/collections/collections.json') as object));

/** The set installed as @iconify-json/<prefix>, with its info.json, or undefined. */
export function installedSet(prefix: string): IconSet | undefined {
  try {
    return { ...(readJson(`@iconify-json/${prefix}/icons.json`) as IconifyJSON), info: readJson(`@iconify-json/${prefix}/info.json`) } as IconSet;
  } catch {
    return undefined;
  }
}

/** The subset file's contents, for the code under `root`. */
export function subsetFile(root = ROOT): string {
  return `${JSON.stringify(subset(usedIcons(root, iconifyPrefixes()), installedSet), null, 2)}\n`;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(SUBSET, subsetFile());
  console.log(`Wrote ${relative(process.cwd(), SUBSET)}`);
}
