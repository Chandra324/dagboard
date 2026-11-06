// The single-user workspace's repo layout, as far as more than the app writes it: where a
// dagboard's `.dgb` file and a workspace brick's `.py` file go, and the `pyproject.toml` that names
// the workspace's library. The app's bundles and folder syncs write the whole layout
// (singleuser/monoserver's bundles/repo.ts), and the account service's hosted MCP endpoint writes a
// dagboard and its bricks into the subscriber's workspace on their account, so both name
// the files the same way. Errors are RepoLayoutErrors, which the app answers as INVALID_ARGUMENT.
// The lock, `.dagboard/lock.json`, keeps the git libraries' commits the dagboards pin, the
// one commit of each library that the dagboards' files name by the library alone, and the
// release of the managed Python environment the workspace runs on.
import { titleFileName } from './bundles.ts';
import { isCommit, isPublishedNamespace } from './sources.ts';

/** The workspace's `pyproject.toml`, whose `[tool.bricks]` names its library. */
export const PYPROJECT = 'pyproject.toml';
/** The folder of the dagboards' files. */
export const DAGBOARDS_FOLDER = 'dagboards';
/** The index of the sample dagboards a repo offers the gallery, such as the default library's. */
export const SAMPLES_INDEX = `${DAGBOARDS_FOLDER}/index.json`;
/** The end of a dagboard's file's name. */
export const DGB_EXTENSION = '.dgb';
/** The end of the file of a dagboard's results, which the user keeps with it. */
export const RESULTS_EXTENSION = '.results.json';
const INIT = '__init__.py';

/** A layout that can't hold a name, or a `pyproject.toml` that names no library. */
export class RepoLayoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepoLayoutError';
  }
}

/**
 * A file name for an id: its UTF-8 bytes, with letters, digits, `_`, `-` and `.` kept and every
 * other byte percent-encoded, as is a leading `.`, so the name is never hidden. Different ids
 * give different names, and decodeURIComponent gives the id back.
 */
export function fileName(id: string): string {
  let name = '';
  for (const byte of new TextEncoder().encode(id)) {
    const c = String.fromCharCode(byte);
    name += /[A-Za-z0-9_.-]/.test(c) && !(name === '' && c === '.') ? c : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return name;
}

/**
 * A brick's module path as a path in its package: its dotted parts as folders, each as fileName
 * keeps it, so `txt.uppercase` is `txt/uppercase`. Throws a RepoLayoutError for a name with an
 * empty part, or a part `__init__`, which no file can hold.
 */
export function modulePath(name: string): string {
  const parts = name.split('.');
  if (parts.some((part) => part === '' || part === '__init__')) {
    throw new RepoLayoutError(`the brick ${JSON.stringify(name)} can't be kept as a file: its name has an empty part, or __init__`);
  }
  return parts.map(fileName).join('/');
}

/** The path of the dagboard titled `title`'s `.dgb` file. */
export const dgbPath = (title: string): string => `${DAGBOARDS_FOLDER}/${titleFileName(title)}${DGB_EXTENSION}`;
/** The path of the file of the dagboard titled `title`'s results, when the user keeps them with it. */
export const resultsPath = (title: string): string => `${DAGBOARDS_FOLDER}/${titleFileName(title)}${RESULTS_EXTENSION}`;
/** The path of the workspace brick `name`'s code, in the package of the workspace's library. */
export const brickPath = (library: string, name: string): string => `${library}/${modulePath(name)}.py`;

/** The brick a `.py` path in the package holds, or undefined when no brick's name gives that path. */
export function brickOfPath(path: string): string | undefined {
  if (!path.endsWith('.py') || path.split('/').at(-1) === INIT) {
    return undefined;
  }
  try {
    const name = path.slice(0, -'.py'.length).split('/').map((part) => decodeURIComponent(part)).join('.');
    return `${modulePath(name)}.py` === path ? name : undefined;
  } catch {
    return undefined;
  }
}

/** The title a `.dgb` file's name gives, such as `prices` for `prices.dgb`, or undefined when no title's file has that name. */
export function titleOfDgbName(name: string): string | undefined {
  if (!name.endsWith(DGB_EXTENSION)) {
    return undefined;
  }
  const stem = name.slice(0, -DGB_EXTENSION.length);
  try {
    const title = decodeURIComponent(stem);
    return title !== '' && titleFileName(title) === stem ? title : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A git library's commit that the repo's dagboards pin, in the lock's `commits`, with the
 * tag it had when it was picked: the tag is for display only, since tags move, and the commit
 * always wins. A bundle that carries the commit's git objects names its tree too.
 */
export interface PinnedCommit {
  /** The repo on GitHub or GitLab, its namespace `<host>/<path>` in lower case (publishedNamespace). */
  repo: string;
  /** The commit's full hash. */
  commit: string;
  /** Default: none, for a commit no tag named. */
  tag?: string;
  /** The SHA-1 of the commit's tree, which the bundle's git objects hold. Default: none, for a bundle that carries none. */
  tree?: string;
  /**
   * Whether it's a commit only a workspace has, the user's change to the library, which only
   * the bundle's git objects hold. Default: false, for one of the repo's.
   */
  local?: true;
  /** For a local commit whose bundle carries its commits, the local branch it's on. */
  branch?: string;
  /**
   * For a local commit whose bundle carries its commits, the repo's commit they start on,
   * and its tree, which the bundle's git objects hold too.
   */
  base?: { commit: string; tree: string };
  /**
   * The library its `pyproject.toml` names, when this is the lock's one commit of it: the
   * dagboards' files name its bricks `<library>/<module.path>`, and the lock gives the commit.
   * Default: none, so they name them `<repo>@<commit>/<module.path>`.
   */
  library?: string;
}

/**
 * What a bundle's git objects carry of a pinned commit: its tree, and for a local commit
 * whose commits they carry, back to the repo's, its branch and base.
 */
export interface PackedCommit {
  tree: string;
  branch?: string;
  base?: { commit: string; tree: string };
}

/** `pin`, with what a bundle's git objects carry of its commit, by commit, or as it is when they carry none of it. */
export function packedPin<T extends PinnedCommit>(pin: T, packed: ReadonlyMap<string, PackedCommit>): T {
  const carried = packed.get(pin.commit);
  if (carried === undefined) return pin;
  const { tree, branch, base } = carried;
  return { ...pin, tree, ...(pin.local === true && branch !== undefined && base !== undefined && { branch, base }) };
}

/**
 * The lock's `commits`: the pins by repo, then commit, each with its tag, tree and library where it
 * has them. Throws a RepoLayoutError for a repo that isn't one on GitHub or GitLab, a commit or tree
 * that isn't a full hash, an empty tag, a library that isn't a Python identifier, a commit pinned
 * twice, or a library named by two pins.
 */
export function pinnedCommitsJson(pins: readonly PinnedCommit[]): PinnedCommit[] {
  const sorted = [...pins].sort((a, b) => order(a.repo, b.repo) || order(a.commit, b.commit));
  const libraries = new Set<string>();
  sorted.forEach((pin, i) => {
    checkPin(pin, `the pin of ${pin.repo} at ${pin.commit}`);
    if (i > 0 && sorted[i - 1]!.repo === pin.repo && sorted[i - 1]!.commit === pin.commit) {
      throw new RepoLayoutError(`the lock pins ${pin.repo} at ${pin.commit} twice`);
    }
    if (pin.library !== undefined && libraries.has(pin.library)) {
      throw new RepoLayoutError(`the lock gives the library ${pin.library} two commits`);
    }
    if (pin.library !== undefined) libraries.add(pin.library);
  });
  return sorted.map(({ repo, commit, tag, tree, local, branch, base, library }) => ({
    repo, commit, ...(tag !== undefined && { tag }), ...(tree !== undefined && { tree }), ...(local === true && { local }),
    ...(branch !== undefined && { branch }), ...(base !== undefined && { base: { commit: base.commit, tree: base.tree } }),
    ...(library !== undefined && { library }),
  }));
}

/** The pins in a lock's `commits`, as pinnedCommitsJson writes them. Throws a RepoLayoutError for anything else. */
export function readPinnedCommits(value: unknown = []): PinnedCommit[] {
  if (!Array.isArray(value)) throw new RepoLayoutError('the lock\'s "commits" must be a list');
  const pins = value.map((entry: unknown, i): PinnedCommit => {
    const where = `the lock's commits[${i}]`;
    const shape = `${where} must be {"repo", "commit", "tag"?, "tree"?, "local"?: true, "branch"?, "base"?: {"commit", "tree"}, "library"?}`;
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new RepoLayoutError(shape);
    const { repo, commit, tag, tree, local, branch, base, library } = entry as Record<string, unknown>;
    const { commit: baseCommit, tree: baseTree } = (typeof base === 'object' && base !== null ? base : {}) as Record<string, unknown>;
    if (typeof repo !== 'string' || typeof commit !== 'string' || (tag !== undefined && typeof tag !== 'string') || (tree !== undefined && typeof tree !== 'string')
      || (local !== undefined && local !== true) || (branch !== undefined && typeof branch !== 'string')
      || (base !== undefined && (typeof baseCommit !== 'string' || typeof baseTree !== 'string')) || (library !== undefined && typeof library !== 'string')) {
      throw new RepoLayoutError(shape);
    }
    return {
      repo, commit, ...(tag !== undefined && { tag }), ...(tree !== undefined && { tree }), ...(local === true && { local }),
      ...(branch !== undefined && { branch }), ...(base !== undefined && { base: { commit: baseCommit as string, tree: baseTree as string } }),
      ...(library !== undefined && { library }),
    };
  });
  return pinnedCommitsJson(pins);
}

function checkPin({ repo, commit, tag, tree, local, branch, base, library }: PinnedCommit, where: string): void {
  if (!isPublishedNamespace(repo)) throw new RepoLayoutError(`${where}: ${JSON.stringify(repo)} isn't a repo on GitHub or GitLab, in lower case`);
  if (!isCommit(commit)) throw new RepoLayoutError(`${where}: ${JSON.stringify(commit)} isn't a commit's full hash`);
  if (tree !== undefined && !isCommit(tree)) throw new RepoLayoutError(`${where}: ${JSON.stringify(tree)} isn't a tree's full hash`);
  if (tag !== undefined && tag.trim() === '') throw new RepoLayoutError(`${where}: its tag is empty`);
  if ((branch !== undefined || base !== undefined) && local !== true) throw new RepoLayoutError(`${where}: only a local commit has a branch and a base`);
  if (branch !== undefined && branch.trim() === '') throw new RepoLayoutError(`${where}: its branch is empty`);
  if (base !== undefined && (!isCommit(base.commit) || !isCommit(base.tree))) throw new RepoLayoutError(`${where}: its base isn't a commit's and a tree's full hashes`);
  if (library !== undefined && !LIBRARY_NAME.test(library)) throw new RepoLayoutError(`${where}: ${JSON.stringify(library)} can't name a library: it must be a Python identifier`);
}

/** A library's name, as `[tool.bricks]` gives it: a Python identifier. */
const LIBRARY_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/**
 * The pins, each with the library its dagboards name it by when it's that library's one commit in
 * the lock, and without one otherwise. A library keeps the commit the previous lock gave it
 * while the pins still have that commit, so the files written with that lock read the same, and
 * otherwise takes its one pinned commit. A library the pins have at several commits, from one repo
 * or a fork's, and one named as `taken` names another, gets none, so its dagboards name its bricks
 * `<repo>@<commit>/<module.path>`, as before.
 * @param pins the pins, which may carry a library from an earlier lock
 * @param names the library each pin's commit is, as its `pyproject.toml` names it, by `<repo>@<commit>`, where it's known
 * @param options.previous the pins of the lock the folder's files were written with. Default: none, for files all written now
 * @param options.taken the names the files give other libraries, such as the app's and the workspace's own
 */
export function withLibraries<T extends PinnedCommit>(
  pins: readonly T[], names: ReadonlyMap<string, string>, { previous = [], taken = [] }: { previous?: readonly PinnedCommit[]; taken?: Iterable<string> } = {},
): T[] {
  const key = ({ repo, commit }: PinnedCommit) => `${repo}@${commit}`;
  const unavailable = new Set(taken);
  const chosen = new Map<string, string>();
  for (const pin of previous) {
    if (pin.library !== undefined && !unavailable.has(pin.library) && !chosen.has(pin.library) && ![...chosen.values()].includes(key(pin))
      && pins.some((other) => key(other) === key(pin))) {
      chosen.set(pin.library, key(pin));
    }
  }
  const byName = new Map<string, string[]>();
  for (const pin of pins) {
    const name = names.get(key(pin));
    if (name !== undefined && LIBRARY_NAME.test(name) && !unavailable.has(name)) byName.set(name, [...(byName.get(name) ?? []), key(pin)]);
  }
  for (const [name, keys] of byName) {
    if (!chosen.has(name) && keys.length === 1 && ![...chosen.values()].includes(keys[0]!)) chosen.set(name, keys[0]!);
  }
  const libraryOf = new Map([...chosen].map(([name, pin]) => [pin, name]));
  return pins.map((given) => {
    const pin: T = { ...given };
    delete pin.library;
    const library = libraryOf.get(key(pin));
    return library === undefined ? pin : { ...pin, library };
  });
}

/** Code-unit order, as the lock sorts its other lists. */
const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The `pyproject.toml` of a workspace whose library is `library`. */
export function pyprojectText(library: string): string {
  return `[project]\nname = "${library}"\nversion = "0.1.0"\n\n[tool.bricks]\nname = "${library}"\nbrowser-exclude = []\n`;
}

/** What a `pyproject.toml` says of its library in `[tool.bricks]`. */
export interface PyprojectLibrary {
  /** The library's name, which its package is named too */
  name: string;
  /** Module paths that a browser can't run, each with what's under it, which the app leaves out */
  browserExclude: string[];
  /**
   * The managed Python environment's optional packages that its bricks import, by their names in
   * Pyodide's lock, such as `scipy` or `scikit-learn`: the app loads them when a dagboard
   * that uses the library opens, and refuses a brick's import of any other package beyond the base.
   */
  packages: string[];
  /**
   * The oldest release of the managed Python environment its bricks run on, such as `py-2026.10`:
   * a workspace on an older one is offered the update. Default: none, so any release.
   */
  requiresEnvironment?: string;
}

/**
 * Whether a `pyproject.toml` has a `[tool.bricks]` table, as a workspace's does and a plain
 * Python project's doesn't, whether or not the table names a library.
 */
export const hasBricksTable = (text: string): boolean => text.split(/\r?\n/).some((line) => tableHeader(line) === 'tool.bricks');

/**
 * The library a `pyproject.toml` names: `[tool.bricks]`'s `name`, with `browser-exclude`'s module
 * paths, the optional `packages` it declares and the environment release it `requires-environment`.
 * It reads the TOML the repo needs, tables and keys with strings and lists of strings, and skips
 * the rest. Throws a RepoLayoutError for one without a name, with a list that isn't one, or with a
 * release that isn't one's name.
 */
export function readPyproject(text: string): PyprojectLibrary {
  const bricks = tomlTable(text, 'tool.bricks');
  const name = bricks.get('name');
  if (typeof name !== 'string' || name === '') {
    throw new RepoLayoutError(`${PYPROJECT} has no [tool.bricks] name`);
  }
  const exclude = bricks.get('browser-exclude') ?? [];
  if (!Array.isArray(exclude)) {
    throw new RepoLayoutError(`${PYPROJECT}: [tool.bricks] browser-exclude should list module paths`);
  }
  const packages = bricks.get('packages') ?? [];
  if (!Array.isArray(packages) || packages.some((pkg) => !PACKAGE_NAME.test(pkg))) {
    throw new RepoLayoutError(`${PYPROJECT}: [tool.bricks] packages should list packages by name, such as "scipy"`);
  }
  const requires = bricks.get('requires-environment');
  if (requires !== undefined && (typeof requires !== 'string' || !isEnvironmentRelease(requires))) {
    throw new RepoLayoutError(`${PYPROJECT}: [tool.bricks] requires-environment should name an environment release, such as "py-2026.10"`);
  }
  return { name, browserExclude: exclude, packages, ...(requires !== undefined && { requiresEnvironment: requires }) };
}

// An environment release's name: py-<year>.<month>, and .<n> for a later one in the same month
const ENVIRONMENT_RELEASE = /^py-(\d{4})\.(0[1-9]|1[0-2])(?:\.([1-9]\d{0,5}))?$/u;

/**
 * Whether `name` names a release of the managed Python environment: `py-<year>.<month>`,
 * such as `py-2026.10`, Pyodide's release with our bridge and the default libraries, or
 * `py-2026.10.1` for a later one in the same month.
 */
export const isEnvironmentRelease = (name: string): boolean => ENVIRONMENT_RELEASE.test(name);

/** Release order: below 0 when `a` is older than `b`. Throws a RepoLayoutError for a name that isn't a release's. */
export function compareEnvironmentReleases(a: string, b: string): number {
  const parts = (name: string): number[] => {
    const match = ENVIRONMENT_RELEASE.exec(name);
    if (match === null) {
      throw new RepoLayoutError(`${JSON.stringify(name)} isn't an environment release, such as "py-2026.10"`);
    }
    return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  };
  const [x, y] = [parts(a), parts(b)];
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]!;
}

/** The newest of `releases`, or undefined for none. */
export const newestEnvironmentRelease = (releases: Iterable<string>): string | undefined =>
  [...releases].reduce<string | undefined>((newest, release) => (newest === undefined || compareEnvironmentReleases(release, newest) > 0 ? release : newest), undefined);

/** A package's name, as Pyodide's lock gives it: PEP 503's normalized form, such as `scikit-learn`. */
const PACKAGE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * A `pyproject.toml` with its library renamed: `[tool.bricks]`'s `name`, and `[project]`'s when it
 * was the library's too, each value replaced where it is, so the rest of the file stays as the user
 * left it. A file without `[tool.bricks]` gets one at its end.
 */
export function withLibraryName(text: string, library: string): string {
  let old: string | undefined;
  try {
    old = readPyproject(text).name;
  } catch {
    // None to follow in [project]
  }
  const lines = text.split('\n');
  let table = '';
  let renamed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const header = tableHeader(line);
    if (header !== undefined) {
      table = header;
      continue;
    }
    const entry = keyValue(line);
    const { value, end } = entry?.key === 'name' ? tomlValue(entry.value) : { value: undefined, end: 0 };
    if (entry !== undefined && typeof value === 'string' && (table === 'tool.bricks' || (table === 'project' && value === old))) {
      lines[i] = `${line.slice(0, entry.at)}"${library}"${entry.value.slice(end)}`;
      renamed ||= table === 'tool.bricks';
    }
  }
  const renamedText = lines.join('\n');
  return renamed ? renamedText : `${renamedText}${renamedText === '' || renamedText.endsWith('\n') ? '' : '\n'}\n[tool.bricks]\nname = "${library}"\n`;
}

// A TOML table's keys with string values, or lists of strings, as far as the file is read
function tomlTable(text: string, name: string): Map<string, string | string[]> {
  const found = new Map<string, string | string[]>();
  const lines = text.split(/\r?\n/);
  let table = '';
  for (let i = 0; i < lines.length; i++) {
    const header = tableHeader(lines[i]!);
    if (header !== undefined) {
      table = header;
      continue;
    }
    const entry = keyValue(lines[i]!);
    if (table !== name || entry === undefined) {
      continue;
    }
    let source = entry.value;
    // A list can run over several lines
    while (source.trimStart().startsWith('[') && !listEnds(source) && i + 1 < lines.length) {
      source += `\n${lines[++i]}`;
    }
    const { value } = tomlValue(source);
    if (value !== undefined) {
      found.set(entry.key, value);
    }
  }
  return found;
}

// A table's name, or an array of tables', which never names a table read here
function tableHeader(line: string): string | undefined {
  if (/^\s*\[\[/.test(line)) {
    return `[[${line.trim()}]]`;
  }
  return /^\s*\[\s*([A-Za-z0-9_.\- ]+?)\s*\]\s*(#.*)?$/.exec(line)?.[1]?.replace(/\s*\.\s*/g, '.');
}

// A key and where its value starts in the line
function keyValue(line: string): { key: string; at: number; value: string } | undefined {
  const match = /^(\s*)("([^"\\]*)"|'([^']*)'|[A-Za-z0-9_-]+)(\s*=\s*)/.exec(line);
  if (match === null) {
    return undefined;
  }
  const at = match[0].length;
  return { key: match[3] ?? match[4] ?? match[2]!, at, value: line.slice(at) };
}

// Whether a list's text has its closing bracket, outside strings and comments
function listEnds(source: string): boolean {
  let quote: string | undefined;
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (quote !== undefined) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '#') {
      const end = source.indexOf('\n', i);
      if (end < 0) return false;
      i = end;
    } else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return true;
  }
  return false;
}

// A value at the start of `source`: a string, a list of strings, or undefined for anything else,
// with where it ends
function tomlValue(source: string): { value: string | string[] | undefined; end: number } {
  const string = (from: number): { value: string; end: number } | undefined => {
    const quote = source[from];
    if (quote === "'") {
      const end = source.indexOf("'", from + 1);
      return end < 0 ? undefined : { value: source.slice(from + 1, end), end: end + 1 };
    }
    if (quote !== '"') {
      return undefined;
    }
    let value = '';
    for (let i = from + 1; i < source.length; i++) {
      const c = source[i]!;
      if (c === '"') return { value, end: i + 1 };
      if (c === '\n') return undefined;
      if (c !== '\\') {
        value += c;
        continue;
      }
      const escape = source[++i];
      const simple: Record<string, string> = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };
      if (escape !== undefined && Object.hasOwn(simple, escape)) {
        value += simple[escape];
      } else if (escape === 'u' || escape === 'U') {
        const digits = source.slice(i + 1, i + 1 + (escape === 'u' ? 4 : 8));
        if (!/^[0-9A-Fa-f]+$/.test(digits)) return undefined;
        value += String.fromCodePoint(parseInt(digits, 16));
        i += digits.length;
      } else {
        return undefined;
      }
    }
    return undefined;
  };
  const start = source.length - source.trimStart().length;
  if (source[start] !== '[') {
    return string(start) ?? { value: undefined, end: start };
  }
  const items: string[] = [];
  let i = start + 1;
  for (;;) {
    const skipped = /^(\s|,|#[^\n]*)*/.exec(source.slice(i))![0].length;
    i += skipped;
    if (source[i] === ']') return { value: items, end: i + 1 };
    const item = string(i);
    if (item === undefined) return { value: undefined, end: i };
    items.push(item.value);
    i = item.end;
  }
}
