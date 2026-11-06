// The app's third-party licences: a Vite plugin that writes licenses.txt into the
// build, which About links (the licenses slot, src/shell-slots.ts). It lists:
// - each npm package with code in a bundle, the app's or a worker's, or with a file in the build,
//   such as a font that a stylesheet names, with its licence and the text of each licence file in
//   the package;
// - each icon set the app draws, from the icon subset, whose Tabler is also the picker's full set;
// - with the Pyodide host's assets in the build, Pyodide's runtime with its CPython, and each
//   package of the assets' lock that this repo doesn't build, with the licence from its wheel;
// - with the webR host's assets in the build, webR's runtime and R's, with their licence texts,
//   which the assets hold, and where their source is;
// - then the public datasets in the wheels this repo builds, with their sources (DATA);
// - and the data the sample dagboards' snapshots hold, with each sample's credit and licence,
//   unless it's made up.
// The texts come from the packages. Pyodide's npm package and its standard library ship none, so
// those two are listed with the URL of theirs.
//
// Its check fails the build on an npm package whose licence vite/allowed-licenses.ts
// doesn't allow, so every build checks them; with the assets, on such a wheel too; and on a data
// file in one of this repo's wheels that DATA doesn't list; and with webR's assets, on a webR, an R
// or a recommended R package that RUNTIMES doesn't name by its version.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { SAMPLES, SYNTHETIC, type Sample } from '@microquant/samples';
import { MANIFEST, packageLicenseFile, R_PACKAGE_FILES } from '@microquant/webr-host/plan';
import type { Plugin, Rollup } from 'vite';
import { BY_NAME, entryFor, READ_BY_HAND, refusal, RUNTIMES } from './allowed-licenses.ts';
import { ROOT, SUBSET, type IconSet } from './icon-subset.ts';
import { PYODIDE_ASSETS } from './pyodide-assets.ts';
import { WEBR_ASSETS } from './webr-assets.ts';

/** The file's name in the build. */
export const LICENSES_FILE = 'licenses.txt';

/** A package's licence files: LICENSE, LICENCE, COPYING and NOTICE, with any suffix. */
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([-._].*)?$/i;

const RULE = '-'.repeat(80);
const heading = (title: string) => `${'='.repeat(80)}\n${title}\n${'='.repeat(80)}`;
const text = (contents: string) => contents.replace(/\r\n?/g, '\n').replace(/\s+$/, '');

/** The folder of the npm package that holds module `id`, or undefined for the app's own code. */
export function packageFolder(id: string): string | undefined {
  const file = id.replace(/^\0/, '').split('?')[0]!;
  const at = file.lastIndexOf('/node_modules/');
  if (at < 0) return undefined;
  const [scope, name] = file.slice(at + '/node_modules/'.length).split('/');
  return `${file.slice(0, at)}/node_modules/${scope!.startsWith('@') ? `${scope}/${name}` : scope}`;
}

/** The licence a package.json declares, as SPDX, or undefined. */
function declaredLicense(json: { license?: unknown; licenses?: unknown }): string | undefined {
  const name = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : typeof value === 'object' && value !== null && 'type' in value ? String(value.type) : undefined;
  if (json.license !== undefined) return name(json.license);
  if (Array.isArray(json.licenses)) return json.licenses.map(name).filter(Boolean).join(' OR ') || undefined;
  return undefined;
}

/** Where a package.json says the package's source is, as a URL, or undefined. */
export function sourceUrl(json: { repository?: unknown; homepage?: unknown }): string | undefined {
  const repository = typeof json.repository === 'object' && json.repository !== null && 'url' in json.repository ? json.repository.url : json.repository;
  if (typeof repository === 'string') {
    // npm's shorthands, github:owner/repo and owner/repo, and git's URLs
    const shorthand = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(repository);
    if (shorthand) return `https://github.com/${shorthand[1]}`;
    return repository
      .replace(/^git\+/, '')
      .replace(/^(?:git|ssh):\/\/(?:git@)?/, 'https://')
      .replace(/^git@([^:]+):/, 'https://$1/')
      .replace(/\.git$/, '');
  }
  return typeof json.homepage === 'string' ? json.homepage : undefined;
}

/** A package's section: its name and version, its licence, and its licence files' texts; and why the check refuses it, if it does. */
function packageSection(folder: string): { key: string; section: string; refused?: string } {
  const json = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
    license?: unknown;
    licenses?: unknown;
    repository?: unknown;
    homepage?: unknown;
  };
  const files = readdirSync(folder)
    .filter((file) => LICENSE_FILE.test(file) && statSync(join(folder, file)).isFile())
    .sort();
  const texts = files.map((file) => (files.length > 1 ? `${file}:\n\n` : '') + text(readFileSync(join(folder, file), 'utf8')));
  const key = `${json.name} ${json.version}`;
  return {
    key,
    refused: entryFor(BY_NAME, json.name, json.version) === undefined ? refusal(declaredLicense(json)) : undefined,
    section: [
      RULE,
      key,
      `License: ${declaredLicense(json) ?? 'none declared'}`,
      ...(sourceUrl(json) === undefined ? [] : [`Source: ${sourceUrl(json)}`]),
      RULE,
      texts.join('\n\n') || 'The package has no licence file.',
    ].join('\n'),
  };
}

/** The icon sets' section: each set's name, version, author and licence. */
function iconSetsSection(sets: IconSet[]): string {
  return sets
    .map(({ prefix, info }) => {
      const link = (url?: string) => (url ? ` (${url})` : '');
      return [
        `${info.name}${info.version ? ` ${info.version}` : ''} (${prefix}), by ${info.author.name}${link(info.author.url)}`,
        `License: ${info.license.title}${link(info.license.url)}`,
      ].join('\n');
    })
    .join('\n\n');
}

/**
 * The names of the Python packages this repo builds: bridge-core, the host's module and the brick
 * libraries, in userlibs/py/<name> or userlibs/<name>/py.
 */
function ownPythonPackages(root: string): Set<string> {
  const userlibs = join(root, 'userlibs');
  const folders = [
    join(root, 'common', 'workers', 'py'),
    join(root, 'singleuser', 'workers', 'pyodide-host', 'py'),
    ...(existsSync(join(userlibs, 'py')) ? readdirSync(join(userlibs, 'py')).map((name) => join(userlibs, 'py', name)) : []),
    ...(existsSync(userlibs) ? readdirSync(userlibs).map((name) => join(userlibs, name, 'py')) : []),
  ];
  return new Set(
    folders
      .filter((folder) => existsSync(join(folder, 'pyproject.toml')))
      .map((folder) => /^name\s*=\s*"([^"]+)"/m.exec(readFileSync(join(folder, 'pyproject.toml'), 'utf8'))?.[1])
      .filter((name): name is string => name !== undefined)
      .map(normalizePython),
  );
}

/** A Python package's name as the lock has it (PEP 503). */
const normalizePython = (name: string): string => name.toLowerCase().replace(/[-_.]+/g, '-');

/** A wheel's licence, from its METADATA, and the texts of its licence files. */
export function wheelLicense(wheel: Uint8Array): { license?: string; texts: string[] } {
  const isLicenseFile = (name: string) => {
    const [, inside] = /^[^/]+\.dist-info\/(.+)$/.exec(name) ?? [];
    return inside !== undefined && (inside.startsWith('licenses/') || LICENSE_FILE.test(inside));
  };
  const files = unzipSync(wheel, { filter: ({ name }) => /^[^/]+\.dist-info\/METADATA$/.test(name) || isLicenseFile(name) });
  const metadata = Object.entries(files).find(([name]) => name.endsWith('/METADATA'))?.[1];
  const headers = metadata === undefined ? '' : strFromU8(metadata).split(/\r?\n\r?\n/)[0]!;
  // A header's value, with its continuation lines
  const values = (key: string) =>
    [...headers.matchAll(new RegExp(`^${key}: ?(.*(?:\\r?\\n[ \\t].*)*)`, 'gm'))].map(([, value]) => value!.replace(/\r?\n[ \t]+/g, '\n').trim());
  const [expression] = values('License-Expression');
  const [license] = values('License');
  const classifiers = values('Classifier')
    .filter((value) => value.startsWith('License :: '))
    .map((value) => value.split(' :: ').at(-1)!);
  const short = license !== undefined && license !== '' && !license.includes('\n') && license.length <= 80 ? license : undefined;
  const texts = Object.entries(files)
    .filter(([name]) => isLicenseFile(name))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, contents]) => text(strFromU8(contents)));
  // A License field that holds the licence's text, when the wheel has no file for it
  if (texts.length === 0 && license !== undefined && short === undefined && license !== '') texts.push(text(license));
  return { license: expression ?? short ?? (classifiers.length > 0 ? classifiers.join(' OR ') : undefined), texts };
}

/** A data file in a wheel this repo builds: a public dataset, which licenses.txt credits, or data the repo made up. */
export type DataFile =
  | { file: string; title: string; source: string; license: string; citation: string }
  | { file: string; madeUp: string };

/** The data files in this repo's wheels, by their path in the wheel, from the libraries' READMEs. */
export const DATA: DataFile[] = [
  {
    file: 'examples/data/co2_mauna_loa_monthly.csv',
    title: 'The monthly mean CO2 at Mauna Loa Observatory, Hawaii, from March 1958 to August 2026, in ppm.',
    source:
      "NOAA Global Monitoring Laboratory's co2_mm_mlo.txt, through the datasets/co2-ppm mirror on GitHub (https://github.com/datasets/co2-ppm), which reformats it, retrieved on 2026-10-19. Data from March 1958 to April 1974 were measured by C. David Keeling of the Scripps Institution of Oceanography.",
    license:
      "A work of the US government, in the public domain; the mirror is under the ODC Public Domain Dedication and Licence. NOAA asks users not to claim the data as their own, imply NOAA's endorsement, or present a changed copy as official.",
    citation: 'Dr. Xin Lan, NOAA/GML (gml.noaa.gov/ccgg/trends/) and Dr. Ralph Keeling, Scripps Institution of Oceanography (scrippsco2.ucsd.edu/).',
  },
  {
    file: 'examples/data/ecb_euro_rates_monthly.csv',
    title:
      "The European Central Bank's euro foreign exchange reference rates for ten currencies, on the last day of each month that has a rate, from 1999-01-29 to 2026-09-30.",
    source: "The ECB's reference rates, as published, through the Frankfurter API (https://api.frankfurter.dev/v1), retrieved on 2026-10-19.",
    license: 'The ECB allows its statistics to be reused with the source acknowledged.',
    citation: 'Source: European Central Bank.',
  },
  {
    file: 'examples/data/football_premier_league_2023_24.csv',
    title: "The 380 matches of the English Premier League's 2023/24 season, with their full-time scores.",
    source:
      "openfootball's football.json (https://github.com/openfootball/football.json), 2023-24/en.1.json, reformatted as CSV, retrieved on 2026-10-21.",
    license: 'CC0 1.0 Universal: dedicated to the public domain.',
    citation: 'openfootball (https://github.com/openfootball).',
  },
  { file: 'examples/data/health_daily.csv', madeUp: "A made-up person's health log for 2025, generated by health/sample.py (userlibs/examples/py/README.md)" },
  // The README records no source: the funds and managers are made up, and the values are generated,
  // since a symbol's price and sector change at random from one log to the next
  { file: 'examples/data/position_timeseries.csv', madeUp: 'Positions of made-up funds and managers (userlibs/examples/py/README.md)' },
  { file: 'examples/data/positions.csv', madeUp: 'Positions of made-up funds and managers, by symbol (userlibs/examples/py/README.md)' },
  // Not a dataset: the host's copy of the assets' environment.json, which their build writes
  { file: 'pyodide_host_environment.json', madeUp: "The managed Python environment's base, allow-list and declarations (build/plan.ts in pyodide-host)" },
];

/** A wheel's files that hold neither code nor its metadata. */
export function dataFiles(wheel: Uint8Array): string[] {
  const files: string[] = [];
  unzipSync(wheel, {
    filter: ({ name }) => {
      if (!name.endsWith('/') && !/^[^/]+\.dist-info\//.test(name) && !/(\.pyc?|\.pyi|(^|\/)py\.typed)$/.test(name)) files.push(name);
      return false;
    },
  });
  return files.sort();
}

type Dataset = Extract<DataFile, { source: string }>;
const isDataset = (data: DataFile): data is Dataset => 'source' in data;

/** The Data section, for the public datasets among `files`, or undefined when there are none. */
function dataSection(files: Set<string>): string | undefined {
  const datasets = DATA.filter(isDataset).filter(({ file }) => files.has(file));
  if (datasets.length === 0) return undefined;
  return datasets
    .map(({ file, title, source, license, citation }) =>
      [RULE, file, RULE, title, `Source: ${source}`, `License: ${license}`, `Cite as: ${citation}`].join('\n'),
    )
    .join('\n\n');
}

/** The Samples section: the data the samples' snapshots hold that isn't made up, with where it's from and its terms. */
function samplesSection(samples: readonly Sample[]): string | undefined {
  const credited = samples.filter(({ licence }) => licence !== SYNTHETIC);
  if (credited.length === 0) return undefined;
  return credited.map(({ id, credit, licence }) => [RULE, id, RULE, credit, `License: ${licence}`].join('\n')).join('\n\n');
}

interface Lock {
  info: { python: string };
  packages: Record<string, { name: string; version: string; file_name: string }>;
}

/**
 * The Python and Data sections, for the Pyodide assets in `assets`, with what the check refuses,
 * or undefined when there are none.
 */
function pythonSections(assets: string, root: string): { python: string; data?: string; refused: string[] } | undefined {
  const lockFile = join(assets, 'pyodide-lock.json');
  if (!existsSync(lockFile)) return undefined;
  const lock = JSON.parse(readFileSync(lockFile, 'utf8')) as Lock;
  const pyodide = (JSON.parse(readFileSync(createRequire(import.meta.url).resolve('pyodide/package.json'), 'utf8')) as { version: string }).version;
  const python = lock.info.python;
  const own = ownPythonPackages(root);
  const runtime = [
    RULE,
    `Pyodide ${pyodide}, with CPython ${python} and its standard library`,
    RULE,
    `Pyodide: MPL-2.0, https://github.com/pyodide/pyodide/blob/${pyodide}/LICENSE`,
    `CPython: the PSF License Agreement (PSF-2.0), https://docs.python.org/${python.split('.').slice(0, 2).join('.')}/license.html`,
  ].join('\n');
  const refused: string[] = [];
  const packages = Object.values(lock.packages)
    .filter(({ name }) => !own.has(normalizePython(name)))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, version, file_name }) => {
      const { license, texts } = file_name.endsWith('.whl') ? wheelLicense(readFileSync(join(assets, file_name))) : { texts: [] };
      const byHand = entryFor(READ_BY_HAND, name, version);
      const why = refusal(license, byHand);
      if (why !== undefined) refused.push(`Python ${name} ${version}: ${why}`);
      // The licence read by hand, as SPDX, where the metadata's isn't
      const shown = byHand === undefined ? (license ?? 'none declared') : `${byHand.license} (its metadata says ${license === undefined ? 'none' : `"${license}"`})`;
      const lines = [RULE, `${name} ${version}`, `License: ${shown}`, `Source: https://pypi.org/project/${name}/${version}/`, RULE];
      return [...lines, texts.join('\n\n') || 'The package has no licence file.'].join('\n');
    });
  // This repo's wheels, whose data files DATA must list
  const listed = new Set(DATA.map(({ file }) => file));
  const data = new Set<string>();
  const ownWheels = Object.values(lock.packages)
    .filter(({ name, file_name }) => own.has(normalizePython(name)) && file_name.endsWith('.whl'))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const { file_name } of ownWheels) {
    for (const file of dataFiles(readFileSync(join(assets, file_name)))) {
      data.add(file);
      if (!listed.has(file)) refused.push(`${file_name}!${file}: a data file that DATA doesn't list (vite/licenses.ts)`);
    }
  }
  return { python: [runtime, ...packages].join('\n\n'), data: dataSection(data), refused };
}

/** Where webR's and R's sources are, for a version. */
const R_SOURCES = {
  webR: (version: string) => `https://github.com/r-wasm/webr/tree/v${version}`,
  R: (version: string) => `https://cran.r-project.org/src/base/R-${version.split('.')[0]}/R-${version}.tar.gz`,
};

/** The R section, for the webR host's assets in `assets`, with what the check refuses, or undefined when there are none. */
function rSection(assets: string): { r: string; refused: string[] } | undefined {
  const manifest = join(assets, MANIFEST);
  if (!existsSync(manifest)) return undefined;
  const { webr, r } = JSON.parse(readFileSync(manifest, 'utf8')) as { webr: string; r: string };
  const refused: string[] = [];
  const section = (name: string, version: string, title: string, source: string, file: string) => {
    const entry = entryFor(RUNTIMES, name, version);
    if (entry === undefined) refused.push(`${name} ${version}: a runtime that RUNTIMES doesn't name by its version`);
    return [RULE, title, `License: ${entry?.license ?? 'not allowed'}`, `Source: ${source}`, RULE, text(readFileSync(join(assets, file), 'utf8'))].join('\n');
  };
  return {
    r: [
      section('webR', webr, `webR ${webr}, which runs R in WebAssembly`, R_SOURCES.webR(webr), 'LICENSE.md'),
      section('R', r, `R ${r}, with its base packages, as webR ${webr} builds it`, R_SOURCES.R(r), 'R-COPYING'),
      // R's packages, which a brick's first library() mounts from the assets: the recommended ones
      // and the R bridge's own
      ...R_PACKAGE_FILES.map((pkg) =>
        section(
          pkg.name,
          pkg.version,
          `${pkg.name} ${pkg.version}, an R package a brick loads with library(${pkg.name}), as webR's package repository builds it`,
          pkg.source,
          packageLicenseFile(pkg),
        ),
      ),
    ].join('\n\n'),
    refused,
  };
}

interface LicensesOptions {
  /** The Pyodide host's assets, which the build copies. */
  assets?: string;
  /** The webR host's assets, which the build copies. */
  webr?: string;
  /** The icon sets the app draws. */
  iconSets?: () => IconSet[];
  /** The repo's root, for the Python packages it builds. */
  root?: string;
  /** The samples the build packs, whose data the file credits. */
  samples?: readonly Sample[];
}

/**
 * The file's contents, for the npm packages in `folders`, and what the check refuses: each
 * package whose licence vite/allowed-licenses.ts doesn't allow, and each data file DATA doesn't list.
 */
export function readLicenses(
  folders: Iterable<string>,
  { assets = PYODIDE_ASSETS, webr = WEBR_ASSETS, iconSets = subsetSets, root = ROOT, samples = SAMPLES }: LicensesOptions = {},
): { file: string; refused: string[] } {
  const packages = new Map<string, string>();
  const refused: string[] = [];
  for (const folder of folders) {
    const { key, section, refused: why } = packageSection(folder);
    packages.set(key, section);
    if (why !== undefined) refused.push(`npm ${key}: ${why}`);
  }
  const python = pythonSections(assets, root);
  const r = rSection(webr);
  const credited = samplesSection(samples);
  const file = `${[
    "dagboard.ai ships the third-party software below, under these licences. Each package's section has the text of the licence files it ships, and where its source is.",
    heading('npm packages'),
    ...[...packages.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, section]) => section),
    heading('Icon sets'),
    iconSetsSection(iconSets()),
    ...(python === undefined ? [] : [heading('Python'), python.python]),
    ...(r === undefined ? [] : [heading('R'), "R bricks run on webR, which the app loads only when one runs, in a worker of its own, unmodified.", r.r]),
    ...(python?.data === undefined ? [] : [heading('Data'), "The brick libraries ship these public datasets, with where they're from and how to cite them.", python.data]),
    ...(credited === undefined ? [] : [heading('Samples'), "The sample dagboards' snapshots hold this data, with where it's from; the other samples' data is made up.", credited]),
  ].join('\n\n')}\n`;
  return { file, refused: [...refused.sort(), ...(python?.refused ?? []), ...(r?.refused ?? [])] };
}

/** The file's contents, for the npm packages in `folders`. */
export const licensesFile = (folders: Iterable<string>, options: LicensesOptions = {}): string => readLicenses(folders, options).file;

/** The sets of the app's icon subset. */
const subsetSets = (): IconSet[] => JSON.parse(readFileSync(SUBSET, 'utf8')) as IconSet[];

/**
 * The plugins that write licenses.txt: `app` for the app's build, and `worker` for each worker's,
 * which add the packages in their bundles to the file the app's build writes.
 */
export function licenses(options: LicensesOptions = {}): { app: Plugin; worker: () => Plugin } {
  const folders = new Set<string>();
  // Vite names an asset's source file from its root
  let root = process.cwd();
  const collect = (bundle: Rollup.OutputBundle) => {
    for (const output of Object.values(bundle)) {
      // A package's file that the build copies, such as a font that a stylesheet names
      if (output.type === 'asset') {
        for (const name of output.originalFileNames) {
          const folder = packageFolder(resolve(root, name));
          if (folder !== undefined) folders.add(folder);
        }
        continue;
      }
      for (const [id, { renderedLength }] of Object.entries(output.modules)) {
        // A stylesheet's module renders no code, since its CSS goes to its own file
        const folder = renderedLength > 0 || /\.css($|\?)/.test(id) ? packageFolder(id) : undefined;
        if (folder !== undefined) folders.add(folder);
      }
    }
  };
  return {
    app: {
      name: 'licenses',
      apply: 'build',
      configResolved(config) {
        root = config.root;
      },
      buildStart() {
        folders.clear();
      },
      // The workers' builds have run by then, since the app's modules that start them bundle them
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          collect(bundle);
          const { file, refused } = readLicenses(folders, options);
          if (refused.length > 0) {
            this.error(`The app ships what vite/allowed-licenses.ts doesn't allow:\n${refused.join('\n')}`);
          }
          this.emitFile({ type: 'asset', fileName: LICENSES_FILE, source: file });
        },
      },
    },
    worker: () => ({
      name: 'licenses-worker',
      apply: 'build',
      configResolved(config) {
        root = config.root;
      },
      generateBundle(_, bundle) {
        collect(bundle);
      },
    }),
  };
}
