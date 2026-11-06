// A package file: reading one, checking it against its pin and writing one, as `npm pack` does.

import { formatProblems } from '../json-schema.ts';
import { MANIFEST_VERSION, manifestProblems, type WidgetManifest, type WidgetPackage } from '../widgets.ts';
import { invalid, messageOf, WidgetPackageError } from './errors.ts';
import { MANIFEST_FILE, MAX_PACKAGE_BYTES, PACKAGE_EXTENSION } from './limits.ts';
import { gunzip, gzip, NPM_ROOT, readTar, writeTar } from './tarball.ts';

/** What installing a package records: its name and version, from its manifest, and the file's SHA-256. */
export interface WidgetPin {
  name: string;
  version: string;
  /** The package file's SHA-256, in lower-case hex. */
  sha256: string;
}

/** A package file as read: the package, and the pin its bytes give. */
export interface PackageFile {
  pkg: WidgetPackage;
  pin: WidgetPin;
  /** The file's size, in bytes. */
  size: number;
}

/** The SHA-256 of a file, in lower-case hex. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Reads a package file: a gzipped tarball whose widget.json, at its root or in its one top folder,
 * is a valid manifest, with the script and stylesheet it names, in UTF-8. Other files are left
 * out. Throws a WidgetPackageError for anything else, or a file larger than the limits.
 */
export async function readPackageFile(bytes: Uint8Array): Promise<PackageFile> {
  const { root, files } = await packageFiles(bytes);
  const text = (path: string, what: string): string => {
    const file = files.get(root + path);
    if (file === undefined) {
      throw invalid(`the package has no ${path}, its manifest's ${what}`);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(file);
    } catch {
      throw invalid(`the package's ${path} isn't UTF-8 text`);
    }
  };
  let manifest: unknown;
  try {
    manifest = JSON.parse(text(MANIFEST_FILE, 'file'));
  } catch (err) {
    throw err instanceof WidgetPackageError ? err : invalid(`the package's ${MANIFEST_FILE} isn't JSON: ${messageOf(err)}`);
  }
  const version = (manifest as { manifestVersion?: unknown } | null)?.manifestVersion;
  if (typeof version === 'number' && version > MANIFEST_VERSION) {
    throw new WidgetPackageError('newer', `the package's manifest is version ${version}, newer than ${MANIFEST_VERSION}, the one this app reads: update the app to install it`);
  }
  const problems = formatProblems(manifestProblems(manifest));
  if (problems.length > 0) {
    throw invalid(`the package's ${MANIFEST_FILE} isn't valid: ${problems.join('; ')}`);
  }
  const valid = manifest as WidgetManifest;
  const pkg: WidgetPackage = { manifest: valid, script: text(valid.script, 'script') };
  if (valid.stylesheet !== undefined) {
    pkg.stylesheet = text(valid.stylesheet, 'stylesheet');
  }
  return { pkg, pin: { name: valid.name, version: valid.version, sha256: await sha256Hex(bytes) }, size: bytes.length };
}

/**
 * Every regular file a package file holds, by its path in the tarball, and its root, the folder of
 * its widget.json, such as `npm pack`'s `package/`: all of them, where readPackageFile reads only the
 * ones its manifest names, for a check of what else it holds, such as the extensions registry's.
 * Throws a WidgetPackageError as readPackageFile does, for a file that isn't a package.
 */
export async function packageFiles(bytes: Uint8Array): Promise<{ root: string; files: Map<string, Uint8Array> }> {
  if (bytes.length > MAX_PACKAGE_BYTES) {
    throw invalid(`the package is ${bytes.length} bytes, more than the ${MAX_PACKAGE_BYTES} a package may have`);
  }
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    throw invalid(`the file isn't a package: a package is a gzipped tarball, ${PACKAGE_EXTENSION}`);
  }
  const files = readTar(await gunzip(bytes));
  return { root: packageRoot(files), files };
}

/**
 * Reads a package file and checks it against its pin: its name, its version and its SHA-256. Throws
 * a WidgetPackageError, `changed`, for a file that isn't the pinned one, and as readPackageFile does
 * for one that can't be read.
 */
export async function checkPackageFile(bytes: Uint8Array, pin: WidgetPin): Promise<PackageFile> {
  const sha256 = await sha256Hex(bytes);
  if (sha256 !== pin.sha256) {
    throw new WidgetPackageError('changed', `${pin.name} ${pin.version} isn't the package installed: its SHA-256 is ${sha256}, and the one installed had ${pin.sha256}`);
  }
  const file = await readPackageFile(bytes);
  if (file.pin.name !== pin.name || file.pin.version !== pin.version) {
    throw new WidgetPackageError('changed', `the package pinned as ${pin.name} ${pin.version} says it's ${file.pin.name} ${file.pin.version}`);
  }
  return file;
}

/**
 * A package file of a package: its widget.json, script and stylesheet under `package/`, as `npm
 * pack` writes them, in a gzipped tarball whose files have npm's fixed time, no owner and mode
 * 644. Throws a WidgetPackageError for a package whose manifest isn't valid.
 */
export async function writePackageFile(pkg: WidgetPackage): Promise<Uint8Array> {
  const problems = formatProblems(manifestProblems(pkg.manifest));
  if (problems.length > 0) {
    throw invalid(`the manifest isn't valid: ${problems.join('; ')}`);
  }
  if ((pkg.manifest.stylesheet === undefined) !== (pkg.stylesheet === undefined)) {
    throw invalid(`${pkg.manifest.name}'s stylesheet and its manifest's don't agree`);
  }
  const encode = (text: string) => new TextEncoder().encode(text);
  const files = new Map<string, Uint8Array>([[MANIFEST_FILE, encode(`${JSON.stringify(pkg.manifest, null, 2)}\n`)]]);
  files.set(pkg.manifest.script, encode(pkg.script));
  if (pkg.manifest.stylesheet !== undefined) {
    files.set(pkg.manifest.stylesheet, encode(pkg.stylesheet!));
  }
  return gzip(writeTar(files, NPM_ROOT));
}

// The folder of the package's files, with its `/`: '' when widget.json is at the root, or the one top folder that holds it
function packageRoot(files: Map<string, Uint8Array>): string {
  if (files.has(MANIFEST_FILE)) {
    return '';
  }
  const roots = [...files.keys()].filter((path) => /^[^/]+\/widget\.json$/.test(path)).map((path) => path.slice(0, -MANIFEST_FILE.length));
  if (roots.length !== 1) {
    throw invalid(roots.length === 0
      ? `the package has no ${MANIFEST_FILE}, at its root or in its top folder`
      : `the package has a ${MANIFEST_FILE} in more than one folder: ${roots.join(', ')}`);
  }
  return roots[0]!;
}
