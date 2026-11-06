// A package as npm names it: its name and exact version, as asked for, its reference and its file's name.

import { invalid } from './errors.ts';
import { PACKAGE_EXTENSION } from './limits.ts';

/** A package asked for by its name, as npm spells names, and an exact version, or none for its latest. */
export interface PackageSpec {
  name: string;
  version?: string;
}

// A name as npm spells a new package's, scoped or not, and an exact version, as semver spells one
const NAME = /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/;
export const MAX_NAME = 214;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/;

/** Whether `name` is a package's name as npm spells a new one, such as `@acme/candlestick`. */
export const isPackageName = (name: string): boolean => name.length <= MAX_NAME && NAME.test(name);

/** Whether `version` is an exact version, as semver spells one, such as `1.2.0`. */
export const isExactVersion = (version: string): boolean => VERSION.test(version);

/**
 * A package asked for as npm writes it: its name and, after an `@`, an exact version, such as
 * `@acme/candlestick@1.2.0`, or its name alone, for its latest version. Throws a
 * WidgetPackageError, `invalid`, for anything else, such as a range or a tag.
 */
export function parsePackageSpec(spec: string): PackageSpec {
  const text = spec.trim();
  const at = text.indexOf('@', 1);
  const name = at < 0 ? text : text.slice(0, at);
  const version = at < 0 ? undefined : text.slice(at + 1);
  if (!isPackageName(name)) {
    throw invalid(`${JSON.stringify(name)} isn't a package's name, such as @acme/candlestick`);
  }
  if (version !== undefined && !isExactVersion(version)) {
    throw invalid(`${JSON.stringify(version)} isn't an exact version, such as 1.2.0`);
  }
  return { name, ...(version !== undefined && { version }) };
}

/**
 * A package's reference on npm: `npm:<name>@<version>`, such as
 * `npm:@acme/candlestick@1.2.0`, which names it in the registry and the lock, beside its pin.
 */
export const npmRef = ({ name, version }: { name: string; version: string }): string => `npm:${name}@${version}`;

/** The channel, name and version a reference names, or undefined for one that isn't an `npm:` reference to an exact version. */
export function parsePackageRef(ref: string): { channel: 'npm'; name: string; version: string } | undefined {
  const match = /^npm:(@?[^@]+)@([^@]+)$/.exec(ref);
  if (match === null || !isPackageName(match[1]!) || !isExactVersion(match[2]!)) return undefined;
  return { channel: 'npm', name: match[1]!, version: match[2]! };
}

/** The name of a package's file, as `npm pack` gives it: `acme-candlestick-1.2.0.tgz` for `@acme/candlestick` 1.2.0. */
export function packageFileName({ name, version }: { name: string; version: string }): string {
  return `${name.replace(/^@/, '').replace('/', '-')}-${version}${PACKAGE_EXTENSION}`;
}
