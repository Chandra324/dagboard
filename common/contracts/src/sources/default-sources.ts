// The app's default sources: the libraries and samples every workspace has, which the app reads
// from the archive of a release it pins, rather than building them into its runtime's assets.
// `default-sources.json`, in the app, lists them, with where their archives are and whether
// the app precaches them or fetches each on first use. An entry built from the app's own tree
// names the folders the build zips; one of a published release names its ref and the archive's
// SHA-256. The build turns each into a pin, which the monoserver reads its archive at.

import { localNameProblem } from './namespaces.ts';

/** The format `default-sources.json` is in. */
export const DEFAULT_SOURCES_FORMAT = 'default-sources/1';

/**
 * How the app gets the archives: `precache`, with the release's files, so the app works
 * offline and on first load, or `first-use`, when the monoserver first reads each, which the
 * release's Service Worker then keeps.
 */
export const DEFAULT_SOURCES_FETCHES = ['precache', 'first-use'] as const;
export type DefaultSourcesFetch = (typeof DEFAULT_SOURCES_FETCHES)[number];

/** Where the archives are, and how the app gets them. */
export interface DefaultSourceArchives {
  /** Their folder, ending in `/`: relative to the app's base, as the app's own hosting serves them, or an https URL. */
  url: string;
  fetch: DefaultSourcesFetch;
}

/** What every entry says of its source. */
interface DefaultSourceInfo {
  /** Its namespace, a local name (localNameProblem), which no source the user adds may take. */
  name: string;
  /** What the app calls it. */
  title: string;
  /** Its repo's canonical URI, such as `github.com/micro-quant/brickutils`. */
  repo: string;
}

/**
 * A source of `default-sources.json`: built from the app's own tree, the folders the build zips
 * as they are, or a published release's archive, at its ref, which the archive's SHA-256 pins.
 */
export type DefaultSourceEntry = DefaultSourceInfo & ({ tree: string[] } | { ref: string; sha256: string });

/** `default-sources.json`. */
export interface DefaultSourcesFile {
  format: typeof DEFAULT_SOURCES_FORMAT;
  archives: DefaultSourceArchives;
  sources: DefaultSourceEntry[];
}

/** A default source as the app pins it, which the monoserver reads its archive at. */
export interface DefaultSourcePin extends DefaultSourceInfo {
  /** The release it's at, such as the tag `library/v1.4.3`. */
  ref: string;
  /** The archive's SHA-256, in lower-case hex. */
  sha256: string;
  /** The archive's URL, which the build resolves against the app's base. */
  url: string;
  /** The libraries the archive holds, by name, such as `brickutils`, which the app then lists as its default sources' rather than as built in. */
  libraries: string[];
}

const SHA256 = /^[0-9a-f]{64}$/u;
// <host>/<owner>/<repo>, as a published source's namespace is
const REPO = /^[a-z0-9.-]+\/[\w.-]+\/[\w.-]+$/u;

/** The archive's file name in its folder: the source's name and its SHA-256's first 12 digits, so each release's has its own. */
export const archiveName = ({ name, sha256 }: Pick<DefaultSourcePin, 'name' | 'sha256'>): string => `${name}-${sha256.slice(0, 12)}.zip`;

/** Whether `path` is a folder of a tree, relative and without `.` or `..` parts, such as `py/brickutils`. */
const isTreePath = (path: unknown): path is string =>
  typeof path === 'string' && path !== '' && !path.startsWith('/') && path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * `default-sources.json`'s contents, checked. Throws an Error that says what's wrong: another
 * format, an archives' folder that doesn't end in `/`, a fetch it doesn't know, or a source
 * whose name a local source couldn't have, as one of the app's pages' or another's, or that names
 * neither its tree nor its ref and SHA-256.
 */
export function parseDefaultSources(value: unknown): DefaultSourcesFile {
  if (!isRecord(value) || value.format !== DEFAULT_SOURCES_FORMAT) {
    throw new Error(`default-sources.json isn't in format ${DEFAULT_SOURCES_FORMAT}`);
  }
  const { archives, sources } = value;
  if (!isRecord(archives) || !isText(archives.url) || !archives.url.endsWith('/')) {
    throw new Error("default-sources.json's archives need a url, a folder ending in /");
  }
  if (!DEFAULT_SOURCES_FETCHES.includes(archives.fetch as DefaultSourcesFetch)) {
    throw new Error(`default-sources.json's archives fetch is ${DEFAULT_SOURCES_FETCHES.join(' or ')}, not ${JSON.stringify(archives.fetch)}`);
  }
  if (!Array.isArray(sources)) {
    throw new Error("default-sources.json's sources are a list");
  }
  const names = new Set<string>();
  const entries = sources.map((source: unknown): DefaultSourceEntry => {
    if (!isRecord(source) || typeof source.name !== 'string') {
      throw new Error(`A default source needs a name: ${JSON.stringify(source)}`);
    }
    const { name, title, repo, tree, ref, sha256 } = source;
    const problem = localNameProblem(name, names, []);
    if (problem !== undefined) {
      throw new Error(`The default source ${JSON.stringify(name)} can't have that name: ${problem}`);
    }
    names.add(name);
    if (!isText(title) || typeof repo !== 'string' || !REPO.test(repo)) {
      throw new Error(`The default source ${name} needs a title, and its repo as <host>/<owner>/<repo>`);
    }
    if (tree !== undefined) {
      if (!Array.isArray(tree) || tree.length === 0 || !tree.every(isTreePath) || ref !== undefined || sha256 !== undefined) {
        throw new Error(`The default source ${name}'s tree lists its folders, relative to the libraries' root, and takes no ref or sha256`);
      }
      return { name, title, repo, tree: [...tree] };
    }
    if (!isText(ref) || typeof sha256 !== 'string' || !SHA256.test(sha256)) {
      throw new Error(`The default source ${name} names its tree, or the ref and sha256 of its release's archive`);
    }
    return { name, title, repo, ref, sha256 };
  });
  return { format: DEFAULT_SOURCES_FORMAT, archives: { url: archives.url, fetch: archives.fetch as DefaultSourcesFetch }, sources: entries };
}
