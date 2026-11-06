// Starts Pyodide in the browser from the app's own assets (build/assets.ts): Pyodide itself, its lock,
// which lists only the packages the app ships, and those packages. A release can take Pyodide's
// own files from jsDelivr instead: its core from that folder, and its packages by the
// absolute URLs its lock names, which Pyodide accepts as they are; the lock and the app's own
// wheels stay in the assets. The host's package depends on bridge-core's, which brings numpy,
// pandas, protobuf and the *_pb2 modules.

import type { loadPyodide as LoadPyodide, PyodideAPI } from 'pyodide';

/** The host's package in the assets' lock, the wheel of py/. */
export const HOST_PACKAGE = 'pyodide-host';

/** What the host's worker posts to the window that started it once Pyodide has loaded. */
export const PYODIDE_LOADED = 'mq-pyodide:loaded';

/**
 * What the window posts to a host's worker that it starts before the monoserver's pool asks for
 * one, with the assets that Start will name: the worker starts Pyodide from them at once, and
 * Start finds it started, or starting.
 */
export const PRESTART = 'mq-pyodide:prestart';

/** The message that prestarts a host's worker from `assets`, ending in `/`. */
export interface Prestart {
  kind: typeof PRESTART;
  assets: string;
}

/** Whether `data` is a Prestart message. */
export const isPrestart = (data: unknown): data is Prestart =>
  (data as Partial<Prestart> | null)?.kind === PRESTART && typeof (data as Partial<Prestart>).assets === 'string';

/** Pyodide's own module's default export, which loadPyodide imports unless it's given. */
export type CreatePyodideModule = NonNullable<Parameters<typeof LoadPyodide>[0]>['createPyodideModule'];

/**
 * Starts Pyodide from the folder at `assets`, ending in `/`, with the host's package loaded.
 * `core` is the folder of Pyodide's own module and WebAssembly, the assets by default. Node gives
 * the npm package's, and a release that takes Pyodide's files from jsDelivr gives that folder.
 * `createPyodideModule` is that module's, for a worker that imported it itself. `stdLib` is the
 * standard library's URL, the assets' by default.
 */
export async function loadFromAssets(
  loadPyodide: typeof LoadPyodide,
  assets: string,
  core = assets,
  createPyodideModule?: CreatePyodideModule,
  stdLib = `${assets}python_stdlib.zip`,
): Promise<PyodideAPI> {
  const py = await loadPyodide({
    indexURL: core,
    ...(createPyodideModule !== undefined && { createPyodideModule }),
    stdLibURL: stdLib,
    lockFileURL: `${assets}pyodide-lock.json`,
    packageBaseUrl: assets,
    env: { PYTHONDONTWRITEBYTECODE: '1' },
    stdout: () => {},
    stderr: () => {},
  });
  const errors: string[] = [];
  await py.loadPackage(HOST_PACKAGE, { messageCallback: () => {}, errorCallback: (e) => errors.push(e) });
  if (errors.length > 0) {
    throw new Error(`could not load ${HOST_PACKAGE}: ${errors.join('; ')}`);
  }
  return py;
}
