// Widgets in a dagboard repo: each a folder of readable files under widgets/, and its SHA-256s.

import { titleFileName } from '../bundles.ts';
import { formatProblems } from '../json-schema.ts';
import { MANIFEST_VERSION, manifestProblems, type WidgetManifest, type WidgetPackage } from '../widgets.ts';
import { invalid, messageOf, WidgetPackageError } from './errors.ts';
import { MANIFEST_FILE, MAX_SCRIPT_BYTES } from './limits.ts';
import { sha256Hex } from './package-file.ts';

/** The folder of a dagboard repo that holds its widgets, each in a folder of its own. */
export const REPO_WIDGETS = 'widgets/';

/** The folder of the widget of this type in a repo, with its `/`: `widgets/<type>/`, named as a dagboard's file is by its title. */
export const widgetFolder = (type: string): string => `${REPO_WIDGETS}${titleFileName(type)}/`;

/**
 * A widget's files in its folder of a repo, by path: its widget.json, as a package holds it, and
 * its script and stylesheet as they are, so the folder reads as the code the frame runs.
 */
export function widgetFolderFiles({ manifest, script, stylesheet }: WidgetPackage): Map<string, Uint8Array> {
  const folder = widgetFolder(manifest.widget.subType);
  const text = (value: string) => new TextEncoder().encode(value);
  const files = new Map([[`${folder}${MANIFEST_FILE}`, text(`${JSON.stringify(manifest, null, 2)}\n`)], [`${folder}${manifest.script}`, text(script)]]);
  if (manifest.stylesheet !== undefined) {
    files.set(`${folder}${manifest.stylesheet}`, text(stylesheet ?? ''));
  }
  return files;
}

/**
 * The SHA-256 of a widget's files as its folder holds them (widgetFolderFiles): of the lines
 * `sha256sum` prints for them, by their paths in the folder, in path order, so in its folder
 * `sha256sum dist/widget.js widget.css widget.json | sha256sum` gives it for those files. Unlike a
 * package file's, it doesn't depend on how gzip compresses, so every device and browser gets the
 * same one, which a repo's lock pins.
 */
export async function widgetFilesSha256(pkg: WidgetPackage): Promise<string> {
  const lines = Object.entries(await widgetFileSha256s(pkg)).map(([path, sha256]) => `${sha256}  ${path}\n`);
  return sha256Hex(new TextEncoder().encode(lines.join('')));
}

/**
 * The SHA-256 of each of a widget's files (widgetFolderFiles), in lower-case hex, by its path in
 * the widget's folder, in path order, as `sha256sum` prints them, so a dagboard's source can say
 * which of them changed.
 */
export async function widgetFileSha256s(pkg: WidgetPackage): Promise<Record<string, string>> {
  const folder = widgetFolder(pkg.manifest.widget.subType);
  const files = await Promise.all([...widgetFolderFiles(pkg)].map(async ([path, bytes]) => [path.slice(folder.length), await sha256Hex(bytes)] as const));
  return Object.fromEntries(files.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** The widgets' folders among a repo's paths, each in widgets/ with a widget.json, with their `/`, sorted. */
export function widgetFolders(paths: Iterable<string>): string[] {
  return [...paths]
    .filter((path) => path.startsWith(REPO_WIDGETS) && path.endsWith(`/${MANIFEST_FILE}`) && path.split('/').length === 3)
    .map((path) => path.slice(0, -MANIFEST_FILE.length))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The widget in a repo's folder, from the repo's files by path. Other files in the folder, such as
 * its sources in src/, are left out. Throws a WidgetPackageError, `newer` for a widget.json of a newer
 * format than this app reads, and `invalid` for a folder without one, one that isn't valid or whose
 * type isn't its folder's, and a script or stylesheet it names that's missing or isn't UTF-8, or a
 * script over MAX_SCRIPT_BYTES.
 */
export function readWidgetFolder(files: Map<string, Uint8Array>, folder: string): WidgetPackage {
  const path = `${folder}${MANIFEST_FILE}`;
  const bytes = files.get(path);
  if (bytes === undefined) {
    throw invalid(`${folder} has no ${MANIFEST_FILE}`);
  }
  let manifest: unknown;
  try {
    manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (err) {
    throw invalid(`${path} isn't JSON: ${messageOf(err)}`);
  }
  const version = (manifest as { manifestVersion?: unknown } | null)?.manifestVersion;
  if (typeof version === 'number' && version > MANIFEST_VERSION) {
    throw new WidgetPackageError('newer', `${path} is version ${version}, newer than the app reads: update the app to open it`);
  }
  const problems = formatProblems(manifestProblems(manifest));
  if (problems.length > 0) {
    throw invalid(`${path} isn't valid: ${problems.join('; ')}`);
  }
  const valid = manifest as WidgetManifest;
  if (widgetFolder(valid.widget.subType) !== folder) {
    throw invalid(`${path} is the widget ${JSON.stringify(valid.widget.subType)}, whose folder is ${widgetFolder(valid.widget.subType)}`);
  }
  const text = (name: string, what: string): string => {
    const file = files.get(`${folder}${name}`);
    if (file === undefined) {
      throw invalid(`${path} names the ${what} ${name}, which ${folder} doesn't have`);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(file);
    } catch (err) {
      throw invalid(`${folder}${name} isn't UTF-8 text: ${messageOf(err)}`);
    }
  };
  const pkg: WidgetPackage = { manifest: valid, script: text(valid.script, 'script') };
  if (new TextEncoder().encode(pkg.script).length > MAX_SCRIPT_BYTES) {
    throw invalid(`${folder}${valid.script} is larger than the ${MAX_SCRIPT_BYTES} bytes a widget's script may have`);
  }
  if (valid.stylesheet !== undefined) {
    pkg.stylesheet = text(valid.stylesheet, 'stylesheet');
  }
  return pkg;
}
