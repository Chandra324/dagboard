// The packages the workspace or the org keeps, as the app lists them, and removing one.

import type { WidgetPackage } from '../widgets.ts';
import type { WidgetPin } from './package-file.ts';

/** A package the workspace or the org keeps: its pin, and where and when it was installed from. */
export interface WidgetRecord extends WidgetPin {
  /** The package file's size, in bytes. */
  size: number;
  /**
   * Where it came from: the package at the source it was downloaded from, such as
   * `registry.npmjs.org/@acme/candlestick`, the repo or folder that brought it, or its file in a
   * backup. An older installation may name a file the user picked.
   */
  source: string;
  /** When it was installed, in RFC 3339. */
  installed: string;
  /**
   * Whether it's the workspace's own widget, which the assistant made or changes, rather
   * than a package from outside. The workspace's repo keeps its files as they are, under
   * `widgets/<type>/`, and the package installed is their cache. Default: false.
   */
  own?: boolean;
  /** For a package from a source: its reference there, such as `npm:@acme/candlestick@1.2.0` (npmRef). */
  ref?: string;
  /** For a package from a source: the registry it was downloaded from, with no trailing `/`, such as NPM_REGISTRY. */
  registry?: string;
  /** For a package from a source: the public repository and commit its provenance attestation names. */
  provenance?: PackageProvenance;
}

/** Where a package from a source was built, as its verified provenance attestation names it (provenance.ts). */
export interface PackageProvenance {
  /** The public repository, such as `https://github.com/acme/candlestick`. */
  repository: string;
  /** The commit, as its full hash. */
  commit: string;
  /** The workflow that built it, with its ref, where the attestation names one. */
  workflow?: string;
}

/**
 * An installed widget package, as the app lists it: its record, and its package, read from where it's
 * kept and checked against the pin. A package that fails its check has no `pkg`, and says why.
 */
export interface InstalledWidget {
  record: WidgetRecord;
  pkg?: WidgetPackage;
  problem?: string;
}

/** No fields yet. */
export type ListWidgetsRequest = Record<string, never>;

export interface ListWidgetsResponse {
  /** By name. */
  widgets: InstalledWidget[];
}

export interface RemoveWidgetRequest {
  /** The package's name. */
  name: string;
}
