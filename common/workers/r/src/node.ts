// webR in Node, for the bridge's tests and the encoder vectors: R/'s code, and webR from .webr/,
// with the bridge's R packages mounted from .webr/packages/, which `npm run fetch` puts there
// (fetch.ts). Nothing is downloaded while R runs.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { R_FILES, RBridge, type RSession } from './bridge.ts';
import { PACKAGES_DIR, WEBR_DIR } from './fetch.ts';
import { BRIDGE_PACKAGES, packageFile } from './packages.ts';

export { WEBR_DIR };

const R_DIR = new URL('../R/', import.meta.url);

/** R/'s files, joined in R_FILES's order, as RBridge.start takes them. */
export function readBridgeSource(): string {
  return R_FILES.map((file) => readFileSync(new URL(file, R_DIR), 'utf8')).join('\n');
}

/** A webR session in this process, as webR's `WebR` gives one. */
export interface NodeWebR extends RSession {
  init(): Promise<void>;
  interrupt(): void;
  close(): void;
}

export interface StartOptions {
  /** Where webR's package is. Default: WEBR_DIR. */
  webrDir?: string;
  /** Whether to mount the bridge's R packages, as a host would. Default: true. */
  packages?: boolean;
}

const FETCH = 'run npm run fetch --workspace @microquant/r-bridge';

/** `text` as an R string literal. */
const rString = (text: string): string => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * Starts webR in this process, from its package in `webrDir`, with the bridge's R packages mounted
 * in R's library, as webR mounts them from the webR host's assets.
 */
export async function startWebR({ webrDir = WEBR_DIR, packages = true }: StartOptions = {}): Promise<NodeWebR> {
  const module = join(webrDir, 'webr.mjs');
  if (!existsSync(module)) {
    throw new Error(`webR isn't in ${webrDir}: ${FETCH}`);
  }
  const files = (packages ? BRIDGE_PACKAGES : []).map((pkg) => ({ name: pkg.name, file: join(webrDir, PACKAGES_DIR, packageFile(pkg)) }));
  const missing = files.find(({ file }) => !existsSync(file));
  if (missing) {
    throw new Error(`The R package ${missing.name} isn't in ${join(webrDir, PACKAGES_DIR)}: ${FETCH}`);
  }
  const { WebR } = (await import(pathToFileURL(module).href)) as { WebR: new (options: object) => NodeWebR };
  const webR = new WebR({ baseUrl: webrDir.endsWith('/') ? webrDir : `${webrDir}/`, interactive: false });
  await webR.init();
  if (files.length === 0) {
    return webR;
  }
  try {
    const mounts = files.map(({ name, file }) => `webr::mount(file.path(.libPaths()[[1L]], ${rString(name)}), ${rString(file)})`);
    await webR.evalRString(`{ ${mounts.join('; ')}; "" }`);
  } catch (err) {
    webR.close();
    throw err;
  }
  return webR;
}

/** webR in this process with the bridge loaded. */
export async function startRBridge(options: StartOptions = {}): Promise<{ webR: NodeWebR; bridge: RBridge }> {
  const webR = await startWebR(options);
  try {
    return { webR, bridge: await RBridge.start(webR, readBridgeSource()) };
  } catch (err) {
    webR.close();
    throw err;
  }
}
