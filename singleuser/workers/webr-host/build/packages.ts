// R's recommended packages for webR in Node: the pinned files the assets hold,
// downloaded into the build's cache unless they're there, and laid out as the assets lay them out,
// in packages/. The host's tests, the R libraries' checks and the samples' recording start the host's
// shims with that folder (packagesShim), so a brick's library(survival) mounts the package from a
// path there, as it mounts it from a URL under the assets in the browser. It needs curl.
//   import { packageAssets } from '@microquant/webr-host/packages';

import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, download } from './assets.ts';
import { PACKAGES_FOLDER, R_PACKAGE_FILES } from './plan.ts';

/**
 * A folder, ending in `/`, that holds R's recommended packages as the assets do, in `packages/`:
 * `assets/` in `cache`, the downloads' folder, where each package is downloaded first unless it's
 * there, and checked against its SHA-256.
 */
export function packageAssets(cache = CACHE, log: (line: string) => void = () => {}): string {
  const assets = join(cache, 'assets');
  mkdirSync(join(assets, PACKAGES_FOLDER), { recursive: true });
  for (const pkg of R_PACKAGE_FILES) {
    copyFileSync(download(pkg, pkg.file, cache, log), join(assets, PACKAGES_FOLDER, pkg.file));
  }
  return `${assets}/`;
}
