// A Vite plugin for the Pyodide host's assets, which the host's build:assets writes to
// its dist/: Vite's dev server serves them at <base>pyodide/, and the build copies them to
// pyodide/ in its folder, so the app fetches them from its own origin. Without them,
// the build warns and goes on, since CI builds the app without Python: then no brick runs. The
// release build puts them in pyodide/<h>/, named by their hash. webR's assets are served
// the same way (vite/webr-assets.ts).
import { cpSync, createReadStream, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/** The host's dist/, beside the src/packages.json that it exports. */
export const PYODIDE_ASSETS = join(dirname(dirname(createRequire(import.meta.url).resolve('@microquant/pyodide-host/packages.json'))), 'dist');

/** Where the app serves them, under its base, but for the release build's pyodide/<h>/. */
export const PYODIDE_PATH = 'pyodide/';

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  // Pyodide 314's core script, an ES module
  '.mjs': 'text/javascript',
  // The R bridge's code, in webR's assets
  '.R': 'text/plain',
  '.wasm': 'application/wasm',
  '.whl': 'application/zip',
  '.zip': 'application/zip',
};

const MISSING = (folder: string) =>
  `${folder} has no Pyodide assets, so no brick will run: build them with npm run build:assets --workspace @microquant/pyodide-host`;

/** Serves `folder` at <base><path> in dev, and copies it to <outDir>/<path> in the build. Default: pyodide/. */
export function pyodideAssets(folder = PYODIDE_ASSETS, { path = PYODIDE_PATH }: { path?: string } = {}): Plugin {
  return servedFolder({ name: 'pyodide-assets', folder, path, built: () => existsSync(join(folder, 'pyodide-lock.json')), missing: MISSING(folder) });
}

interface ServedFolder {
  /** The plugin's name. */
  name: string;
  folder: string;
  /** Where the app serves it, under its base, ending in `/`. */
  path: string;
  /** Whether the folder holds the assets. */
  built(): boolean;
  /** The warning where it doesn't. */
  missing: string;
}

/**
 * Serves a folder of a host's assets at <base><path> in dev, and copies it to <outDir>/<path> in
 * the build, as for Pyodide's, and for webR's (vite/webr-assets.ts). Without the assets, it warns.
 */
export function servedFolder({ name, folder, path: assetsPath, built, missing }: ServedFolder): Plugin {
  let config: ResolvedConfig;
  return {
    name,
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      if (!built()) {
        config.logger.warn(missing);
      }
      const prefix = `${config.base}${assetsPath}`;
      server.middlewares.use((req, res, next) => {
        const path = req.url === undefined ? undefined : decodeURIComponent(new URL(req.url, 'http://app').pathname);
        if (path === undefined || !path.startsWith(prefix)) {
          next();
          return;
        }
        const file = resolve(folder, normalize(path.slice(prefix.length)));
        if (!file.startsWith(resolve(folder) + sep) || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Content-Length', statSync(file).size);
        createReadStream(file).pipe(res);
      });
    },
    writeBundle() {
      if (!built()) {
        this.warn(missing);
        return;
      }
      cpSync(folder, join(resolve(config.root, config.build.outDir), assetsPath), { recursive: true });
    },
  };
}
