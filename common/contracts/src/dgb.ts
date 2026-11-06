// The dagboard file, .dgb, in format dgb/1: one dagboard as JSON that
// people can read, review in a pull request and merge. Both editions read and write it with this
// module, so they write identical files. A file names bricks by reference: its own source's by
// their module path alone, a relative reference, a library's <library>/<module.path>, a
// git library's at the commit the workspace's lock gives it so too, and a git library's at
// another commit pinned to it, <host>/<owner>/<repo>@<sha>/<module.path>.
// Each edition maps references to its own brick ids with a BrickIds.
import { fromJson, type JsonValue, toJson } from '@bufbuild/protobuf';
import schemaJson from '../dgb/dgb.schema.json' with { type: 'json' };
import { type DagboardJson, DagboardSchema, type WidgetJson } from '../shared/ts/dagboard_pb.ts';
import { formatProblems, type JsonSchema, schemaProblems } from './json-schema.ts';
import { gitReference, isCommit, isPublishedNamespace, publishedReference, storedLibraryPrefix, type GitReference } from './sources.ts';

export { gitReference, publishedReference, type GitReference } from './sources.ts';

/** The format this module reads and writes. */
export const DGB_FORMAT = 'dgb/1';

/** The file's JSON Schema, generated from the shared protos (dgb/dgb.schema.json). */
export const dgbSchema: JsonSchema = schemaJson;

/** The library a workspace's own bricks are in, unless the user names it otherwise. */
export const WORKSPACE_LIBRARY = 'workspace';

/**
 * A reference's library and module path, when it names a library's brick: `<library>/<module.path>`,
 * with one `/` and no `.` in the library's name. A reference with no `/` is relative
 * (isRelativeReference), and one to a published source is `<uri>@<version>/<module.path>`
 * (publishedReference), a git reference when its version is a commit (gitReference). Any other
 * reference is a brick's full id, kept as it is, such as the server's
 * `<org>.<bucket>/<environment>/<module.path>`.
 */
export function libraryReference(ref: string): { library: string; path: string } | undefined {
  const parts = ref.split('/');
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '' || parts[0]!.includes('.')) return undefined;
  return { library: parts[0]!, path: parts[1]! };
}

/**
 * Whether a reference is relative: a module path alone, with no `/`, which names a brick of the
 * dagboard's own source, where the edition gives it one, as the single-user app does.
 */
export const isRelativeReference = (ref: string): boolean => ref !== '' && !ref.includes('/');

/**
 * The reference of a git library's brick pinned to a commit, `<repo>@<commit>/<path>`. Throws a
 * DgbError when the repo isn't one on GitHub or GitLab, the commit isn't a full hash, or the path
 * can't be a module path.
 */
export function gitReferenceText(git: GitReference): string {
  const ref = `${git.repo}@${git.commit}/${git.path}`;
  const read = gitReference(ref);
  if (read?.repo !== git.repo || read.commit !== git.commit || read.path !== git.path) {
    throw new DgbError('invalid', `${JSON.stringify(ref)} can't name a git library's brick: give a repo on GitHub or GitLab, a commit's full hash and a module path`);
  }
  return ref;
}

/** A dagboard file's contents, with its bricks named by the edition's ids. */
export interface DgbFile {
  /** The dagboard's title, which is its id in the single-user app. */
  title: string;
  description?: string;
  icon?: string;
  tags?: string[];
  /** The dagboard, in protojson. */
  dagboard: DagboardJson;
}

/** A file as read, with the references that resolve to nothing. */
export interface DgbRead extends DgbFile {
  /**
   * The references that name a library the edition doesn't have, sorted. Their nodes keep the
   * reference as their brick id, so writing the dagboard again gives it back.
   */
  unresolved: string[];
}

/** Why a file can't be read or written. */
export class DgbError extends Error {
  /** `newer` when the file is in a format newer than this one, `invalid` otherwise. */
  readonly reason: 'newer' | 'invalid';

  constructor(reason: 'newer' | 'invalid', message: string) {
    super(message);
    this.name = 'DgbError';
    this.reason = reason;
  }
}

/** How an edition's brick ids and a file's references map to each other. */
export interface BrickIds {
  /**
   * The file's reference for a brick id: the module path alone for a brick of the dagboard's own
   * source, `<library>/<module.path>` for a library's brick, a git library's at its lock's commit
   * too (lockedBrickIds), `<repo>@<commit>/<module.path>` for a git library's at another commit
   * (gitBrickIds), otherwise the id itself.
   */
  reference(id: string): string;
  /**
   * The brick id for a reference, or undefined when it names a library the edition doesn't have,
   * a git library's commit it doesn't have, or a published source's brick at a version that isn't
   * a commit. A full id is itself.
   */
  id(reference: string): string | undefined;
}

/** The dagboard's own source, for its relative references. */
export interface OwnSource {
  /** Its bricks' ids, `<prefix>/<module.path>`, such as the single-user workspace's `_private`. */
  prefix: string;
  /**
   * Its library, as its `[tool.bricks]` names it: a reference `<library>/<module.path>`, as files
   * written before relative references name its bricks, is its brick too.
   */
  library?: string;
}

/**
 * Brick ids where each library's bricks are `<prefix>/<module.path>`, which a file names
 * `<library>/<module.path>`, and the dagboard's own source's, if it has one, which a file names
 * by their module path alone. Any other id is its own reference, as multi-user's
 * `<org>.<bucket>/<environment>/<module.path>` ids are.
 * @param prefixes each library's prefix, by the library's name: in the multi-user edition, the
 *   `<org>.<bucket>/<environment>` that runs it, such as `{examples: 'test.shared/examples'}`
 * @param own the dagboard's own source. Default: none, as in the multi-user edition, which keeps a
 *   reference with no `/` as a full id, as its older ids are, such as `test.akeo.utils.ticker_splitter`.
 */
export function libraryBrickIds(prefixes: Readonly<Record<string, string>>, own?: OwnSource): BrickIds {
  for (const [library, prefix] of Object.entries(prefixes)) {
    if (!/^[^/.]+$/u.test(library)) throw new Error(`${JSON.stringify(library)} can't name a library: it has a / or a .`);
    checkPrefix(prefix);
  }
  if (own !== undefined) checkPrefix(own.prefix);
  const byPrefix = longestFirst(prefixes);
  return {
    reference(id) {
      const relative = own === undefined ? undefined : pathUnder(id, own.prefix);
      if (relative !== undefined) return relative;
      for (const [library, prefix] of byPrefix) {
        const path = pathUnder(id, prefix);
        if (path !== undefined) return `${library}/${path}`;
      }
      return id;
    },
    id(ref) {
      if (isRelativeReference(ref)) return own === undefined ? ref : `${own.prefix}/${ref}`;
      if (publishedReference(ref) !== undefined) return undefined;
      const named = libraryReference(ref);
      if (named === undefined) return ref;
      if (own?.library !== undefined && named.library === own.library) return `${own.prefix}/${named.path}`;
      return Object.hasOwn(prefixes, named.library) ? `${prefixes[named.library]}/${named.path}` : undefined;
    },
  };
}

/**
 * The single-user app's brick ids: a library's bricks are `_root.lib/<library>/<module.path>`,
 * and the workspace's own `_private/<name>`, which a file names by their module path alone, as
 * bricks of the dagboard's own source. A file written before relative references names
 * them as bricks of the workspace's library, and still reads.
 * @param libraries the libraries the app has
 * @param workspace the workspace's library
 */
export function singleUserBrickIds(libraries: Iterable<string>, workspace = WORKSPACE_LIBRARY): BrickIds {
  const prefixes: Record<string, string> = {};
  for (const library of libraries) prefixes[library] = storedLibraryPrefix(library);
  return libraryBrickIds(prefixes, { prefix: '_private', library: workspace });
}

/**
 * Brick ids for the dagboards of a source whose root holds the packages of several libraries, as
 * the default library's does: they name its bricks by their module path from that root,
 * `<package>.<module.path>`, a relative reference whose first part is the package of the library
 * whose brick is `<prefix>/<module.path>`. Any other reference names no brick of the source, and
 * resolves to nothing.
 * @param prefixes each library's prefix, by its package's name, such as `{examples: '_root.lib/examples'}`
 */
export function packagesBrickIds(prefixes: Readonly<Record<string, string>>): BrickIds {
  for (const [name, prefix] of Object.entries(prefixes)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name)) throw new Error(`${JSON.stringify(name)} can't name a package`);
    checkPrefix(prefix);
  }
  const byPrefix = longestFirst(prefixes);
  return {
    reference(id) {
      for (const [name, prefix] of byPrefix) {
        const path = pathUnder(id, prefix);
        if (path !== undefined) return `${name}.${path}`;
      }
      return id;
    },
    id(ref) {
      const dot = ref.indexOf('.');
      const [name, path] = [ref.slice(0, dot), ref.slice(dot + 1)];
      return isRelativeReference(ref) && dot > 0 && path !== '' && Object.hasOwn(prefixes, name) ? `${prefixes[name]}/${path}` : undefined;
    },
  };
}

/**
 * The single-user app's brick ids for the default library's own dagboards, its samples:
 * the library's root holds each library's package, named as the library is, so they name the
 * brick `_root.lib/<library>/<module.path>` as `<library>.<module.path>`.
 * @param libraries the default library's libraries, such as brickutils and examples
 */
export function defaultLibraryBrickIds(libraries: Iterable<string>): BrickIds {
  const prefixes: Record<string, string> = {};
  for (const library of libraries) prefixes[library] = storedLibraryPrefix(library);
  return packagesBrickIds(prefixes);
}

/**
 * Brick ids where the bricks of git libraries, each at the commit it's pinned to, are
 * `<namespace>/<module.path>`, which a file names `<namespace>@<commit>/<module.path>`, and
 * any other brick's are as `ids` has them. A namespace is the repo's canonical URI, `<host>/<path>`
 * in lower case, as single-user's git sources have it (publishedNamespace). A
 * reference to another commit of a repo, or to a repo the edition doesn't have, resolves to nothing.
 * Throws when a namespace isn't a repo's on GitHub or GitLab in lower case, or a commit isn't a full hash.
 * @param ids the edition's other brick ids, such as singleUserBrickIds'
 * @param commits each git library's commit, by its namespace, such as `{'github.com/acme/rates': '<sha>'}`
 */
export function gitBrickIds(ids: BrickIds, commits: Readonly<Record<string, string>>): BrickIds {
  for (const [namespace, commit] of Object.entries(commits)) {
    if (!isPublishedNamespace(namespace)) throw new Error(`${JSON.stringify(namespace)} isn't a repo's on GitHub or GitLab, in lower case`);
    if (!isCommit(commit)) throw new Error(`${JSON.stringify(commit)} isn't a commit's full hash`);
  }
  return {
    reference(id) {
      // A module path has no /, so no repo's bricks are under another repo's namespace
      for (const [namespace, commit] of Object.entries(commits)) {
        const path = pathUnder(id, namespace);
        if (path !== undefined) return gitReferenceText({ repo: namespace, commit, path });
      }
      return ids.reference(id);
    },
    id(ref) {
      const git = gitReference(ref);
      if (git === undefined) return ids.id(ref);
      // Both hosts read a repo's path in any case
      const namespace = git.repo.toLowerCase();
      return Object.hasOwn(commits, namespace) && commits[namespace] === git.commit ? `${namespace}/${git.path}` : undefined;
    },
  };
}

/**
 * Brick ids where a git library's bricks at the commit the workspace's lock gives that library are
 * `<library>/<module.path>` in a file, and `<repo>@<commit>/<module.path>` in the app, as
 * gitReference reads them. Any other brick's are as `ids` has them, so a git library's brick at
 * another commit keeps its pinned reference, and a file that names a brick so still reads.
 * @param ids the edition's other brick ids, such as singleUserBrickIds'
 * @param libraries the lock's commits, each with its library when it's that library's commit in
 *   the lock (repo-layout's PinnedCommit), such as `{repo: 'github.com/acme/rates', commit: '<sha>', library: 'rates'}`
 */
export function lockedBrickIds(ids: BrickIds, libraries: readonly { repo: string; commit: string; library?: string }[]): BrickIds {
  const byName = new Map(libraries.flatMap((pin) => (pin.library === undefined ? [] : [[pin.library, pin] as const])));
  return {
    reference(id) {
      const git = gitReference(id);
      // Both hosts read a repo's path in any case
      const pin = git && [...byName.values()].find(({ repo, commit }) => repo === git.repo.toLowerCase() && commit === git.commit);
      return pin === undefined ? ids.reference(id) : `${pin.library}/${git!.path}`;
    },
    id(ref) {
      const named = libraryReference(ref);
      const pin = named && byName.get(named.library);
      if (pin === undefined) return ids.id(ref);
      // A module path the reference can't pin names no brick
      const git = gitReference(`${pin.repo}@${pin.commit}/${named!.path}`);
      return git === undefined ? undefined : `${pin.repo}@${pin.commit}/${git.path}`;
    },
  };
}

function checkPrefix(prefix: string): void {
  if (prefix === '' || prefix.endsWith('/')) throw new Error(`${JSON.stringify(prefix)} isn't a brick id prefix`);
}

/** The prefixes' entries, the longest prefix first, so a library's bricks are never named by a shorter one. */
const longestFirst = (prefixes: Readonly<Record<string, string>>): [string, string][] =>
  Object.entries(prefixes).sort(([, a], [, b]) => b.length - a.length);

/** The module path of the brick `id` under `prefix`, `<prefix>/<module.path>`, if it's one. */
function pathUnder(id: string, prefix: string): string | undefined {
  const path = id.startsWith(`${prefix}/`) ? id.slice(prefix.length + 1) : '';
  return path !== '' && !path.includes('/') ? path : undefined;
}

/**
 * The file's text: JSON with every object's keys sorted, by UTF-16 code units as JSON
 * canonicalization (RFC 8785) sorts them, two-space indents and a final newline. The dagboard
 * leaves out default values, the fields the protos no longer have, which the gateway discards
 * too, and the values that change without the user changing the dagboard (`followsToday`).
 * Throws a DgbError when the dagboard isn't one, has no title, or names a published source's brick
 * at a version that isn't a commit's full hash, such as a tag.
 * @param file the dagboard and its metadata, with the edition's brick ids
 * @param ids the edition's brick ids
 */
export function writeDgb(file: DgbFile, ids: BrickIds): string {
  let dagboard: DagboardJson;
  try {
    const message = fromJson(DagboardSchema, file.dagboard as JsonValue, { ignoreUnknownFields: true });
    dagboard = toJson(DagboardSchema, message) as DagboardJson;
  } catch (err) {
    throw new DgbError('invalid', `the dagboard isn't one: ${messageOf(err)}`);
  }
  for (const node of Object.values(dagboard.dag?.nodes ?? {})) {
    const id = node.function?.functionId;
    if (id === undefined) continue;
    const ref = ids.reference(id);
    if (publishedReference(ref) !== undefined && gitReference(ref) === undefined) {
      throw new DgbError('invalid', `the dagboard names ${ref}, whose version isn't a commit's full hash: a git library's brick is pinned to its commit`);
    }
    node.function!.functionId = ref;
  }
  for (const widget of inputWidgets(dagboard)) {
    if (followsToday(widget)) delete dagboard.defaultValues?.[widget.id ?? 0];
  }
  if (dagboard.defaultValues && Object.keys(dagboard.defaultValues).length === 0) delete dagboard.defaultValues;

  const out: Record<string, unknown> = { format: DGB_FORMAT, title: file.title, dagboard };
  if (file.description) out.description = file.description;
  if (file.icon) out.icon = file.icon;
  if (file.tags?.length) out.tags = file.tags;
  const problems = schemaProblems(dgbSchema, out);
  if (problems.length > 0) {
    throw new DgbError('invalid', `the dagboard can't be written as ${DGB_FORMAT}: ${formatProblems(problems).join('; ')}`);
  }
  return `${canonicalJson(out)}\n`;
}

/**
 * The dagboard in a file, with its references mapped to the edition's brick ids. A date picker
 * that uses the current date gets today (`followsToday`). Throws a DgbError, with
 * reason `newer` for a format newer than this one, and `invalid` for anything else that isn't a
 * dgb/1 file, such as an unknown field.
 * @param text the file, as text or UTF-8 bytes
 * @param ids the edition's brick ids
 * @param options.now the current date, for date pickers that use it
 */
export function readDgb(text: string | Uint8Array, ids: BrickIds, options: { now?: Date } = {}): DgbRead {
  const { title, description, icon, tags, dagboard: json } = parseDgbFile(text);
  let dagboard: DagboardJson;
  try {
    dagboard = toJson(DagboardSchema, fromJson(DagboardSchema, json as JsonValue)) as DagboardJson;
  } catch (err) {
    throw new DgbError('invalid', `the file isn't a valid ${DGB_FORMAT} dagboard: ${messageOf(err)}`);
  }
  const unresolved = mapBrickIds(dagboard, ids);
  setTodaysDates(dagboard, options.now ?? new Date());
  return {
    title,
    ...(description !== undefined && { description }),
    ...(icon !== undefined && { icon }),
    ...(tags !== undefined && { tags }),
    dagboard,
    unresolved: [...unresolved].sort(),
  };
}

// The file as JSON, checked to be in this format and valid against its schema
function parseDgbFile(text: string | Uint8Array): DgbFile {
  let file: unknown;
  try {
    const source = typeof text === 'string' ? text.replace(/^\uFEFF/u, '') : new TextDecoder('utf-8', { fatal: true }).decode(text);
    file = JSON.parse(source);
  } catch (err) {
    throw new DgbError('invalid', `the file isn't JSON: ${messageOf(err)}`);
  }
  const format = isObject(file) ? file.format : undefined;
  const version = typeof format === 'string' ? /^dgb\/([1-9][0-9]*)$/u.exec(format)?.[1] : undefined;
  if (version === undefined) {
    throw new DgbError('invalid', `the file isn't a dagboard: it has no "format": "${DGB_FORMAT}"`);
  }
  if (Number(version) > 1) {
    throw new DgbError('newer', `the dagboard is in format ${String(format)}, which is newer than ${DGB_FORMAT}, the one this app reads: update the app to open it`);
  }
  const problems = schemaProblems(dgbSchema, file);
  if (problems.length > 0) {
    throw new DgbError('invalid', `the file isn't a valid ${DGB_FORMAT} dagboard: ${formatProblems(problems).join('; ')}`);
  }
  return file as DgbFile;
}

// Maps each function node's reference to the edition's brick id, in place, and gives the references it can't map
function mapBrickIds(dagboard: DagboardJson, ids: BrickIds): Set<string> {
  const unresolved = new Set<string>();
  for (const node of Object.values(dagboard.dag?.nodes ?? {})) {
    const ref = node.function?.functionId;
    if (ref === undefined) continue;
    const id = ids.id(ref);
    if (id === undefined) unresolved.add(ref);
    else node.function!.functionId = id;
  }
  return unresolved;
}

/**
 * Gives each date picker that uses the current date today as its default value, in place. Today is
 * the day in the device's time zone, as a date picker carries a day: its start in UTC. The picker
 * moves it to the chosen time zone's day when it's shown.
 */
function setTodaysDates(dagboard: DagboardJson, now: Date): void {
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().replace('.000Z', 'Z');
  for (const widget of inputWidgets(dagboard)) {
    if (!followsToday(widget)) continue;
    dagboard.defaultValues ??= {};
    dagboard.defaultValues[widget.id ?? 0] ??= { items: [{ value: { scalar: { timestamp: today } } }] };
  }
}

/**
 * A date picker set to use the current date, whose value the app sets to today whenever it opens
 * the dagboard: its default value is the day the dagboard was last saved, so a file leaves it out.
 */
function followsToday(widget: WidgetJson): boolean {
  return widget.widgetSubtype === 'Date Picker' && widget.jsonSettings?.['Use Current Date'] === true;
}

/** The input widgets in every panel of the dagboard. */
function inputWidgets(dagboard: DagboardJson): WidgetJson[] {
  const outputPanels = [...(dagboard.tabs ?? []).flatMap((tab) => tab.outputPanels ?? []), ...(dagboard.modals ?? [])];
  const panels = [
    dagboard.inputPanel,
    ...(dagboard.tabs ?? []).map((tab) => tab.inputPanel),
    ...outputPanels.map((panel) => panel.inputPanel),
    ...outputPanels.flatMap((panel) => (panel.visualizationWidgets ?? []).map((widget) => widget.inputPanel)),
  ];
  return panels.flatMap((panel) => (panel?.inputWidgets ?? []).flatMap((input) => (input.widget ? [input.widget] : [])));
}

/** JSON with every object's keys sorted, and two-space indents. */
function canonicalJson(value: unknown, indent = ''): string {
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return `[\n${value.map((item) => inner + canonicalJson(item, inner)).join(',\n')}\n${indent}]`;
  }
  if (isObject(value)) {
    // Built from the keys, since an object puts keys that are integers first, in numeric order
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    if (keys.length === 0) return '{}';
    const members = keys.map((key) => `${inner}${JSON.stringify(key)}: ${canonicalJson(value[key], inner)}`);
    return `{\n${members.join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
