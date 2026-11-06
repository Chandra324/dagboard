// The sources the user lets packages come from, and checking and installing a package from one.

import type { WidgetPackage } from '../widgets.ts';
import type { PackageProvenance } from './installed.ts';
import type { WidgetPin } from './package-file.ts';

/** npm's public registry, the first source packages may come from. */
export const NPM_REGISTRY = 'https://registry.npmjs.org';

/**
 * A source the user lets packages come from: npm's public registry, a registry of kind
 * `npm` at NPM_REGISTRY, or an org's npm-compatible repository, another `npm` source at its own URL.
 */
export interface PackageSource {
  kind: 'npm';
  /** Where it answers, with no trailing `/`. */
  url: string;
  /** When the user added it, in RFC 3339. */
  added: string;
}

/** No fields yet. */
export type ListPackageSourcesRequest = Record<string, never>;

export interface ListPackageSourcesResponse {
  /** In the order they were added. None until the user adds one. */
  sources: PackageSource[];
}

export interface AddPackageSourceRequest {
  kind: 'npm';
  /** NPM_REGISTRY, the only one for now. */
  url: string;
}

export interface RemovePackageSourceRequest {
  /** The source's URL. */
  url: string;
}

export interface InstallFromSourceRequest {
  /** The URL of a source the user added. */
  source: string;
  /** The package's name, as npm spells it, such as `@acme/candlestick`. */
  name: string;
  /** An exact version. Default: the package's latest. */
  version?: string;
  /**
   * The SHA-256 the package's file must have, in lower-case hex, such as the pin CheckFromSource
   * gave, so the package installed is the one the user checked. Default: any.
   */
  sha256?: string;
}

/** A package to download and check, as InstallFromSource does, without installing it. */
export type CheckFromSourceRequest = Omit<InstallFromSourceRequest, 'sha256'>;

/**
 * A package from a source that passed every check an install makes, and isn't installed:
 * what the app shows the user, with the scan of its script and stylesheet, before they install it.
 */
export interface CheckedPackage {
  /** Its pin: the version found and its file's SHA-256, which InstallFromSource then installs. */
  pin: WidgetPin;
  pkg: WidgetPackage;
  /** Its reference at the source, such as `npm:@acme/candlestick@1.2.0` (npmRef). */
  ref: string;
  /** The registry it was downloaded from, with no trailing `/`. */
  registry: string;
  /** Where its verified provenance attestation says it was built, when the source checks one. */
  provenance?: PackageProvenance;
}
