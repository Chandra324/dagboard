// The default library's release, which the assets take the brick libraries from (step 3),
// and the app and the site their samples: each library's wheel, or an R
// library's source package, and version, the samples, and the release's manifest
// (userlibs/release). LIBRARY_RELEASE is the one place that
// says where the release comes from. Now it's this commit's libraries and samples, which the
// library's own script builds. Once the public dagboard-library is their source, it's a
// GitHub release asset, pinned by version and SHA-256, and only this file changes, besides the
// path of the samples' index, which @microquant/samples imports for the app's pages.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RLibrary } from '@microquant/r-bridge/library';
import { readDescription, readRLibrary } from '@microquant/r-bridge/read-library';

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url)).replace(/\/$/, '');

/**
 * Where the release comes from: `tree`, the libraries in `root`, Python's and R's, and the
 * samples in `samples`, which `script` releases. The hosts' builds take the R libraries from the
 * release's source packages of them, as they take the wheels. Only the in-tree release is
 * built yet; a GitHub release asset is the next kind.
 */
export interface LibrarySource {
  kind: 'tree';
  script: string;
  /** The libraries' root, in either layout of libraryFolders() */
  root: string;
  /** The folder of the samples: dagboards/, each a .dgb file, with their index.json, and answers/ */
  samples: string;
}

export const LIBRARY_RELEASE: LibrarySource = {
  kind: 'tree',
  script: join(ROOT, 'userlibs', 'release', 'release.py'),
  root: join(ROOT, 'userlibs'),
  samples: join(ROOT, 'userlibs'),
};

/** Each language's folder in the libraries' root, and the file that makes a folder a library of it. */
const LANGUAGES = { py: 'pyproject.toml', r: 'DESCRIPTION' } as const;

/**
 * The folders of the libraries of `language` in `root`, as release.py finds them: in the
 * language's folder, py/<name> or r/<name>, or in a folder of their own beside them that holds a
 * library in both languages, <name>/py and <name>/r, as userlibs/examples does with examples and
 * rexamples. By name.
 */
export function libraryFolders(root: string, language: keyof typeof LANGUAGES): string[] {
  const marker = LANGUAGES[language];
  const own = join(root, language);
  const found: [string, string][] = existsSync(own)
    ? readdirSync(own).filter((name) => existsSync(join(own, name, marker))).map((name) => [name, join(own, name)])
    : [];
  if (existsSync(root)) {
    for (const name of readdirSync(root)) {
      if (!(name in LANGUAGES) && existsSync(join(root, name, language, marker))) {
        found.push([name, join(root, name, language)]);
      }
    }
  }
  return found.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, folder]) => folder);
}

/** A library the release holds, as its pyproject.toml names it, and the folder of its sources. */
export interface ReleasedLibrary {
  /** What the app calls it, its [tool.bricks] name, such as examples, which its package is named too */
  name: string;
  /** Its distribution's name, such as microquant-examples */
  distribution: string;
  version: string;
  /** Its pyproject.toml, requirements.txt and modules, which its venv and its file are made from */
  source: string;
}

/** What release.py's build writes in manifest.json (userlibs/release/README.md). */
export interface Manifest {
  format: string;
  version: string;
  commit: string;
  dirty: boolean;
  previous: { tag: string; version: string | null; commit: string } | null;
  /** Each library's wheel, or an R library's source package, <Package>_<Version>.tar.gz */
  libraries: ({ name: string; distribution: string; sha256: string } & ({ wheel: string } | { package: string }))[];
  /** Each sample's file, by its path in the release, such as dagboards/index.json */
  samples: { path: string; sha256: string }[];
  bricks: { added: string[]; changed: string[]; removed: string[] };
}

/** A release built into a folder: its manifest, each library's wheel by its distribution, and the R libraries its source packages hold. */
export interface Release {
  manifest: Manifest;
  wheels: Map<string, string>;
  rLibraries: RLibrary[];
}

export const MANIFEST_FORMAT = 'library-release/1';

/** A string in pyproject.toml's [project] table, such as its name or version. */
export const projectValue = (text: string, key: string): string => tableValue(text, 'project', key);

/** A string in one of pyproject.toml's tables, such as [tool.bricks]' name. */
function tableValue(text: string, name: string, key: string): string {
  const table = new RegExp(`^\\[${name.replaceAll('.', '\\.')}\\][ \\t]*(?:#.*)?$`, 'm').exec(text);
  const rest = table ? text.slice(table.index + table[0].length) : '';
  const body = rest.slice(0, /^\[/m.exec(rest)?.index ?? rest.length);
  const value = new RegExp(`^${key}[ \\t]*=[ \\t]*"([^"\\n]*)"`, 'm').exec(body)?.[1];
  if (!value) {
    throw new Error(`pyproject.toml's [${name}] table has no ${key}`);
  }
  return value;
}

/**
 * The libraries the release holds, without building it: in the tree, each folder with a
 * pyproject.toml, as release.py finds them (libraryFolders()).
 */
export function releasedLibraries(source: LibrarySource = LIBRARY_RELEASE): ReleasedLibrary[] {
  return libraryFolders(source.root, 'py')
    .map((folder) => {
      const text = readFileSync(join(folder, 'pyproject.toml'), 'utf8');
      return { name: tableValue(text, 'tool.bricks', 'name'), distribution: projectValue(text, 'name'), version: projectValue(text, 'version'), source: folder };
    });
}

/**
 * The R libraries, each with its package's code and its bricks, by name, without building
 * the release, as the Node harness and the samples read them: in the tree, each folder with a
 * DESCRIPTION. release.py versions them with the Python libraries, so each
 * carries the release's version in its DESCRIPTION, which the libraries in the tree carry too:
 * refuses one that doesn't.
 */
export function releasedRLibraries(source: LibrarySource = LIBRARY_RELEASE): RLibrary[] {
  const libraries = libraryFolders(source.root, 'r').map(readRLibrary)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const versions = new Set(releasedLibraries(source).map(({ version }) => version));
  const other = libraries.filter(({ version }) => !versions.has(version));
  if (versions.size === 1 && other.length > 0) {
    const listed = other.map(({ name, version }) => `${name} ${version}`).join(', ');
    throw new Error(`The library's release is ${[...versions][0]}, but its R libraries carry ${listed}: run userlibs/release/release.py bump`);
  }
  return libraries;
}

/**
 * The folder of the release's samples, without building it: dagboards/, each a .dgb file, with
 * their index.json, and answers/, which release.py copies into the release as they are. In the
 * tree, the folder it copies them from.
 */
export const releasedSamples = (source: LibrarySource = LIBRARY_RELEASE): string => source.samples;

/** The R libraries the release holds, without reading their code: each one's DESCRIPTION's Package and Version, by name. */
export function plannedRLibraries(source: LibrarySource = LIBRARY_RELEASE): { name: string; version: string }[] {
  return libraryFolders(source.root, 'r')
    .map((folder) => {
      const { Package, Version } = readDescription(readFileSync(join(folder, 'DESCRIPTION'), 'utf8'));
      return { name: Package ?? basename(folder), version: Version ?? '' };
    });
}

function runScript(python: string, args: string[]): void {
  const result = spawnSync(python, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  if (result.error || result.status !== 0) {
    throw new Error(`${python} ${args.join(' ')} failed: ${result.error?.message ?? `exit ${result.signal ?? result.status}`}`);
  }
}

/**
 * Builds the release into `out`, an empty folder, with `python`, a CPython 3.11 or later whose pip
 * builds the wheels, and checks it holds the wheels of releasedLibraries() and the source packages
 * of plannedRLibraries(), at their versions. A build of the app is no release, so it lists the
 * bricks changed since HEAD, not since the previous release: that works in CI's shallow clones,
 * and whether or not the version moved.
 */
export function buildRelease(python: string, out: string, source: LibrarySource = LIBRARY_RELEASE): Release {
  runScript(python, [source.script, 'build', '--out', out, '--python', python, '--since', 'HEAD']);
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8')) as Manifest;
  return { manifest, wheels: releaseWheels(manifest, out, releasedLibraries(source)), rLibraries: releaseRLibraries(manifest, out, plannedRLibraries(source)) };
}

/**
 * The R libraries the release's source packages hold, without the rest of the release:
 * `python`, a CPython 3.11 or later, writes them into `out` with the script's r-packages, which
 * needs no pip, and each is read as buildRelease reads it. The webR host's build takes them so.
 */
export function buildRPackages(python: string, out: string, source: LibrarySource = LIBRARY_RELEASE): RLibrary[] {
  runScript(python, [source.script, 'r-packages', '--out', out]);
  return plannedRLibraries(source).map(({ name, version }) => readRPackage(join(out, `${name}_${version}.tar.gz`), name, version));
}

/**
 * The wheel of each of `planned` in the release in `dir`, by distribution, once its manifest has
 * those libraries alone, at their version, and each wheel is the file it names.
 */
export function releaseWheels(manifest: Manifest, dir: string, planned: ReleasedLibrary[]): Map<string, string> {
  if (manifest.format !== MANIFEST_FORMAT) {
    throw new Error(`${dir}'s manifest is ${manifest.format}, not ${MANIFEST_FORMAT}`);
  }
  const wheels = manifest.libraries.flatMap((library) => ('wheel' in library ? [library] : []));
  const held = wheels.map(({ distribution }) => `${distribution} ${manifest.version}`).sort();
  const wanted = planned.map(({ distribution, version }) => `${distribution} ${version}`).sort();
  if (held.join() !== wanted.join()) {
    throw new Error(`The library's release holds ${held.join(', ') || 'nothing'}, not ${wanted.join(', ') || 'nothing'}`);
  }
  return new Map(wheels.map(({ distribution, wheel, sha256 }) => {
    const path = join(dir, wheel);
    if (!isFile(path, sha256)) {
      throw new Error(`${path} isn't the wheel the release's manifest names`);
    }
    return [distribution, path];
  }));
}

/**
 * The R library in each of `planned`'s source packages in the release in `dir`, by name,
 * once its manifest has those R libraries alone, at their version, and each package is the file
 * it names.
 */
export function releaseRLibraries(manifest: Manifest, dir: string, planned: { name: string; version: string }[]): RLibrary[] {
  const packages = manifest.libraries.flatMap((library) => ('package' in library ? [library] : []));
  const held = packages.map(({ name }) => `${name} ${manifest.version}`).sort();
  const wanted = planned.map(({ name, version }) => `${name} ${version}`).sort();
  if (held.join() !== wanted.join()) {
    throw new Error(`The library's release holds the R libraries ${held.join(', ') || 'none'}, not ${wanted.join(', ') || 'none'}`);
  }
  return packages.map(({ name, package: file, sha256 }) => {
    const path = join(dir, file);
    if (!isFile(path, sha256)) {
      throw new Error(`${path} isn't the R package the release's manifest names`);
    }
    return readRPackage(path, name, manifest.version);
  }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const isFile = (path: string, sha256: string): boolean => existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex') === sha256;

/** The R library in the source package at `path`, which tar unpacks: its folder, `name`, as R CMD build lays it out, at `version`. */
export function readRPackage(path: string, name: string, version: string): RLibrary {
  if (!existsSync(path)) {
    throw new Error(`${path}, the R library ${name}'s source package, isn't there`);
  }
  const tmp = mkdtempSync(join(tmpdir(), 'r-package-'));
  try {
    const result = spawnSync('tar', ['-xzf', path, '-C', tmp], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
    if (result.error || result.status !== 0) {
      throw new Error(`tar couldn't unpack ${path}: ${result.error?.message ?? result.stderr}`);
    }
    if (!existsSync(join(tmp, name, 'DESCRIPTION'))) {
      throw new Error(`${path} has no ${name}/DESCRIPTION, so it isn't the R library ${name}'s source package`);
    }
    const library = readRLibrary(join(tmp, name));
    if (library.name !== name || library.version !== version) {
      throw new Error(`${path} holds ${library.name} ${library.version}, not ${name} ${version}`);
    }
    return library;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
