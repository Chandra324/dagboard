// An R library from its folder, in Node: the package's DESCRIPTION, its R/ files and its
// bricks under inst/bricks/, as the webR host's build packs them and the Node harness loads them.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { declaredPackages, readDescription } from './description.ts';
import type { RLibrary } from './library.ts';

export { declaredPackages, readDescription } from './description.ts';

// The .R files under a folder, by their paths from it with /, sorted as the C locale sorts them
function rFiles(dir: string, from = dir): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? rFiles(join(dir, entry.name), from) : entry.name.endsWith('.R') ? [relative(from, join(dir, entry.name)).split(sep).join('/')] : []))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The R library in `folder`: its name, version and declared packages from its DESCRIPTION, its R/ files in the order
 * its Collate field gives, or else the C locale's, as R installs a package, and its bricks.
 */
export function readRLibrary(folder: string): RLibrary {
  const description = readDescription(readFileSync(join(folder, 'DESCRIPTION'), 'utf8'));
  const { Package: name, Version: version } = description;
  if (!name || !version) {
    throw new Error(`${folder}/DESCRIPTION needs a Package and a Version`);
  }
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name)) {
    throw new Error(`${folder}/DESCRIPTION's Package is ${name}: a library's name has letters and digits alone, since the app's brick ids have no . or / in it`);
  }
  let packages: string[];
  try {
    packages = declaredPackages(description);
  } catch (err) {
    throw new Error(`${folder}/DESCRIPTION's Depends or Imports: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
  }
  // Without empty entries, as roxygen2 writes Collate with an empty first line, and an empty Collate is none, as release.py takes it
  const collate = (description.Collate ?? '').split(/\s+/).filter((file) => file !== '').map((file) => file.replace(/^['"]|['"]$/g, ''));
  const sources = (collate.length > 0 ? collate : rFiles(join(folder, 'R'))).map((file) => ({ path: `R/${file}`, text: readFileSync(join(folder, 'R', file), 'utf8') }));
  const bricks = rFiles(join(folder, 'inst', 'bricks')).map((file) => ({
    path: file.slice(0, -'.R'.length).replaceAll('/', '.'),
    code: readFileSync(join(folder, 'inst', 'bricks', file), 'utf8'),
  }));
  return { name, version, packages, sources, bricks };
}

/** The R libraries in `folder`, each a folder with a DESCRIPTION, by name. */
export function readRLibraries(folder: string): RLibrary[] {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(folder, entry.name, 'DESCRIPTION')))
    .map((entry) => readRLibrary(join(folder, entry.name)))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
