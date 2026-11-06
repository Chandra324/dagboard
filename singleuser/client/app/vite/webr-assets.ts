// A Vite plugin for the webR host's assets, which the host's build:assets writes to its
// dist/: Vite's dev server serves them at <base>webr/, and the build copies them to webr/ in its
// folder, as for the Pyodide host's (vite/pyodide-assets.ts). The window and the R pool fetch them
// only when the first R brick runs. Without them, the build warns and goes on: then no R brick
// runs. The release build puts them in webr/<h>/, named by their hash, every file lazy.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { MANIFEST, PACKAGE } from '@microquant/webr-host/plan';
import type { Plugin } from 'vite';
import { servedFolder } from './pyodide-assets.ts';

/** The host's dist/, where its build:assets writes them. */
export const WEBR_ASSETS = join(PACKAGE, 'dist');

/** Where the app serves them, under its base, but for the release build's webr/<h>/. */
export const WEBR_PATH = 'webr/';

/** Serves `folder` at <base><path> in dev, and copies it to <outDir>/<path> in the build. Default: webr/. */
export function webrAssets(folder = WEBR_ASSETS, { path = WEBR_PATH }: { path?: string } = {}): Plugin {
  return servedFolder({
    name: 'webr-assets',
    folder,
    path,
    built: () => existsSync(join(folder, MANIFEST)),
    missing: `${folder} has no webR assets, so no R brick will run: build them with npm run build:assets --workspace @microquant/webr-host`,
  });
}
