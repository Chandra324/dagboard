// The default library's releases: the bricks each release added, changed and removed,
// which the library's release script records in userlibs/release/releases.json from the release
// tags. The app ships a copy, src/library-releases.json, which the monoserver reads
// (@microquant/pyodide-host/library-releases.json), so that a dagboard built with an older library
// can say which of the bricks it uses changed since. The build copies it, beside src/packages.json.

import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACKAGE } from './plan.ts';

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url)).replace(/\/$/, '');

/** The releases, as the library's release script records them. */
export const LIBRARY_RELEASES = join(ROOT, 'userlibs', 'release', 'releases.json');

/** The copy the app ships. */
const LIBRARY_RELEASES_FILE = join(PACKAGE, 'src', 'library-releases.json');

/** Copies the releases into src/library-releases.json. */
export function copyLibraryReleases(): void {
  copyFileSync(LIBRARY_RELEASES, LIBRARY_RELEASES_FILE);
}
