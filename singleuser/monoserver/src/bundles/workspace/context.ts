// What the parts of the workspace's bundles (workspace.ts) share: the options, the bundle as read, and the helpers each part uses.

import { clone, create, toJson, type DescMessage, type JsonObject, type MessageShape } from '@bufbuild/protobuf';
import { widgetCatalog } from '@microquant/contracts/ai';
import type {
  BundleConflicts, BundleIds, BundleImport, BundleOrigin, BundleWidget, DagboardSource, UpdatedFile,
} from '@microquant/contracts/bundles';
import { gitReference } from '@microquant/contracts/dgb';
import type { PinnedCommit } from '@microquant/contracts/repo-layout';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { widgetFileSha256s, widgetFilesSha256 } from '@microquant/contracts/widget-packages';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { DagboardSchema, type Dagboard } from '@microquant/contracts/shared/dagboard';
import { FunctionInfoSchema, type FunctionInfo, type FunctionMetadata } from '@microquant/contracts/shared/faasd';
import {
  RuntimeEnvironmentIdSchema, type RuntimeDescriptor, type RuntimeEnvironmentId, type RuntimeEnvironmentIdJson,
} from '@microquant/contracts/shared/runtime';
import { AppearanceSchema, UserSettingsSchema, type UserSettings } from '@microquant/contracts/shared/settings';
import { messageOf } from '../../errors.ts';
import { fromGatewayJson, toGatewayJson } from '../../protojson.ts';
import type { FunctionRegistry } from '../../registry/registry.ts';
import { PYODIDE_PYTHON, type RuntimeCatalogue } from '../../runtimes.ts';
import type { DataFile, ObjectKey, ObjectStore } from '../../store/object-store.ts';
import { DAGBOARD } from '../../store/service.ts';
import { InstalledWidgets, listed } from '../../widgets/installed.ts';
import { unifiedDiff } from '../diff.ts';
import { canonicalJson, compare, invalid, sha256 } from '../files.ts';
import type { GitHostsOptions } from '../git-hosts.ts';
import {
  APPEARANCE, bricksOf, EDITION, readBundleFiles, runtimeKey, USER_SETTINGS, widgetTypesOf, type Bundle, type BundleDagboard, type BundleFunction,
} from '../format.ts';
import {
  brickPath, decode, dgbFile, isRepo, LIBRARY_STYLE, readRepo, repoBrickIds, ownWidgetFiles, WORKSPACE_LIBRARY, workspaceBrickName, type Repo,
} from '../repo.ts';
import {
  changedBricks, changedWidgetFiles, changedWidgets, codeHash, dagboardSource, type SourcePin, type SourceRecord, type Sources, type WidgetHashes,
} from '../sources.ts';

/** The id the user's settings and the appearance are kept under, as ui-core saves them through backend-worker. */
export const SETTINGS_ID = 'studio.settings';

// The user settings' styles that are about this browser's copies of the work rather than the
// user's choices: the export reminder's state. They stay with the browser, so export
// leaves them out, and import keeps the workspace's own.
const BROWSER_STYLES = ['exportReminder'];

/** The commit of the workspace's last push to each repo, by `<host>/<path>`, which stays in the browser. */
export const PUSHES: ObjectKey = { type: 'google.protobuf.Struct', id: 'repo.pushes' };

export interface WorkspaceBundlesOptions {
  store: ObjectStore;
  registry: FunctionRegistry;
  runtimes: RuntimeCatalogue;
  /** The clock for when the user trusted a dagboard from outside. */
  now?: () => Date;
  /** How a push reaches the git hosts. Default: the global fetch, to the hosts' own APIs. */
  git?: GitHostsOptions;
  /**
   * The library a git library's commit the workspace keeps is, as its `pyproject.toml` names it, or
   * undefined when the workspace can't open it. Default: none known, so the dagboards' files name
   * its bricks `<repo>@<commit>/<module.path>`.
   */
  pinnedLibrary?: (repo: string, commit: string) => Promise<string | undefined>;
  /**
   * The workspace's release of the managed Python environment: what its lock pins, and what
   * the lock of a bundle it imports pins, which it takes from its own backup, and otherwise records
   * as what the dagboards brought in need. Default: none, so its locks pin no release.
   */
  environment?: BundleEnvironment;
}

/** What WorkspaceBundles reads and tells of the workspace's environment release (environments/workspace.ts). */
interface BundleEnvironment {
  /** The release the workspace's lock pins. */
  locked(): Promise<string | undefined>;
  /** Takes a release from the workspace's own lock, where it's newer. */
  keep(release: string | undefined): Promise<void>;
  /** Records the release the lock of dagboards brought in pins, by id, where it's newer. */
  brought(release: string | undefined, dagboards: readonly string[]): Promise<void>;
}

/** How an import goes: the default writes, as a backup's or a sample's does. */
export interface ImportOptions {
  /** Reads the bundle for its untrusted preview: nothing is written, and none of its code runs. */
  untrusted?: boolean;
  /**
   * Where a bundle from outside came from, which the user trusted: the name of its file, or the
   * origin of a source the user added. The import records it as the source of each dagboard it writes.
   */
  source?: string | BundleOrigin;
}

// A bundle as read, in either format, with a repo's library, its files, a backup's sources, and a
// repo's widget packages, the git libraries' commits its lock pins, and the pack of those it carries
export type ReadBundle = Bundle & {
  library?: string; files: Map<string, Uint8Array>; backup: boolean; sources: Sources; widgets: Repo['widgets']; commits: PinnedCommit[]; pack?: Uint8Array;
  environment?: string;
};

/** The commits a bundle carries the git objects of, `<repo>@<commit>`, each with its tree. */
export const carried = ({ commits, pack }: Pick<ReadBundle, 'commits' | 'pack'>): (PinnedCommit & { tree: string })[] =>
  pack === undefined ? [] : commits.filter((pin): pin is PinnedCommit & { tree: string } => pin.tree !== undefined);

// The ids the workspace has, before an import. Settings are by settingKey, and widget packages by name.
interface Existing {
  dagboards: Set<string>;
  functions: Set<string>;
  data: Set<string>;
  settings: Set<string>;
  widgets: Set<string>;
}

/** What the parts of WorkspaceBundles share: the stores they work on, and the reading and checking that export, import and updates all do. */
export class BundlesContext {
  readonly store: ObjectStore;
  readonly registry: FunctionRegistry;
  readonly runtimes: RuntimeCatalogue;
  readonly now: () => Date;
  readonly git: GitHostsOptions;
  readonly widgets: InstalledWidgets;
  readonly pinnedLibrary: (repo: string, commit: string) => Promise<string | undefined>;
  readonly environment?: BundleEnvironment;

  constructor({ store, registry, runtimes, now = () => new Date(), git = {}, pinnedLibrary = async () => undefined, environment }: WorkspaceBundlesOptions) {
    this.store = store;
    this.environment = environment;
    this.registry = registry;
    this.runtimes = runtimes;
    this.now = now;
    this.git = git;
    this.pinnedLibrary = pinnedLibrary;
    this.widgets = new InstalledWidgets({ store, now });
  }

  /** The names of the app's libraries, whose bricks a repo's dagboards name `<library>/<module.path>`. */
  appLibraries(): string[] {
    return this.registry.libraries().map(({ name }) => name);
  }

  /**
   * A brick's metadata, as the runtime of the workspace's `.py` bricks reads it from its code: the
   * catalogue's Python. Rejects as the runtime does.
   */
  readMetadata(code: string): Promise<FunctionMetadata> {
    return this.registry.readMetadata(this.pythonRuntime(), code);
  }

  // A bundle's files, in either format, as format 1's reader gives them, with a repo's library and
  // whether it's a backup, with its sources then. A repo's brick whose metadata its files don't have has none.
  async read(files: Map<string, Uint8Array>): Promise<ReadBundle> {
    if (!isRepo(files)) {
      return { ...readBundleFiles(files), files, backup: false, sources: new Map(), widgets: [], commits: [] };
    }
    const repo = await readRepo(files, this.appLibraries());
    return {
      formatVersion: repo.formatVersion, edition: repo.edition, build: repo.build, runtimes: repo.lock.runtimes, library: repo.library,
      dagboards: repo.dagboards.map(({ id, dagboard, searchMetadata, snapshot }) => ({ id, dagboard, searchMetadata, ...(snapshot !== undefined && { snapshot }) })),
      functions: repo.bricks.map(({ id, code, metadata }) => ({ id, info: create(FunctionInfoSchema, { code, metadata }) })),
      data: repo.data,
      settings: repo.settings,
      files,
      backup: repo.backup && repo.edition === EDITION,
      sources: repo.sources,
      widgets: repo.widgets,
      commits: repo.lock.commits ?? [],
      ...(repo.pack !== undefined && { pack: repo.pack }),
      ...(repo.lock.environment !== undefined && { environment: repo.lock.environment }),
    };
  }

  // The bundle's widget packages, by name, as its preview shows them: whether one of each name is
  // installed, and why it can't be, when its widget's type is a built-in widget's, another package's
  // that stays installed, or an earlier one of the bundle's. Replacing, as the preview has it, a
  // package of a name the bundle has goes; skipping, it stays, and the bundle's isn't installed.
  async bundleWidgets(bundle: ReadBundle, existing: Existing, conflicts: BundleConflicts = 'replace'): Promise<BundleWidget[]> {
    const builtIn = new Set(widgetCatalog.map(({ subType }) => subType));
    const installed = new Map<string, string>();
    for (const stored of await this.widgets.stored()) {
      const { pkg } = await listed(stored);
      if (pkg !== undefined && (conflicts === 'skip' || !bundle.widgets.some(({ pin }) => pin.name === stored.record.name))) {
        installed.set(pkg.manifest.widget.subType, stored.record.name);
      }
    }
    const taken = new Map<string, string>();
    return [...bundle.widgets].sort((a, b) => compare(a.pin.name, b.pin.name)).map(({ pin, pkg }) => {
      const { license, repository, widget: { kind, subType } } = pkg.manifest;
      const exists = existing.widgets.has(pin.name);
      if (conflicts === 'skip' && exists) {
        return { ...pin, license, repository, kind, subType, exists };
      }
      const refused = builtIn.has(subType)
        ? `its widget's type, ${subType}, is a built-in widget's`
        : installed.has(subType)
          ? `its widget's type, ${subType}, is ${installed.get(subType)}'s, which is installed`
          : taken.has(subType)
            ? `its widget's type, ${subType}, is ${taken.get(subType)}'s, which the bundle has too`
            : undefined;
      if (refused === undefined) {
        taken.set(subType, pin.name);
      }
      return { ...pin, license, repository, kind, subType, exists, ...(refused !== undefined && { refused }) };
    });
  }

  // The SHA-256 of each of the workspace's bricks' code, by name, with `written`'s code in place of theirs
  async brickHashes(written: BundleFunction[] = []): Promise<Map<string, string>> {
    const code = new Map((await this.registry.temporaryBricks()).map(({ functionId, info }) => [functionId, info.code]));
    written.forEach(({ id, info }) => code.set(id, info.code));
    const hashes = new Map<string, string>();
    for (const [id, text] of code) {
      if (PRIVATE.test(id)) {
        hashes.set(id.slice('_private/'.length), await codeHash(text));
      }
    }
    return hashes;
  }

  // The SHA-256 of each installed widget's files, and of each of them, by its type, with `written`'s packages in place of those of their types
  async widgetHashes(written: WidgetPackage[] = []): Promise<Map<string, WidgetHashes>> {
    const packages = new Map<string, WidgetPackage>();
    for (const stored of await this.widgets.stored()) {
      const { pkg } = await listed(stored);
      if (pkg !== undefined) {
        packages.set(pkg.manifest.widget.subType, pkg);
      }
    }
    written.forEach((pkg) => packages.set(pkg.manifest.widget.subType, pkg));
    return new Map(await Promise.all([...packages].map(async ([type, pkg]) => [type, { sha256: await widgetFilesSha256(pkg), files: await widgetFileSha256s(pkg) }] as const)));
  }

  // A repo's brick with the metadata its runtime reads from its code
  async withMetadata(id: string, info: FunctionInfo, library = WORKSPACE_LIBRARY): Promise<FunctionInfo> {
    try {
      return create(FunctionInfoSchema, { code: info.code, metadata: await this.readMetadata(info.code) });
    } catch (err) {
      throw invalid(`${brickPath(library, workspaceBrickName(id))} can't be read as a brick: ${messageOf(err)}`);
    }
  }

  // The runtime that runs the workspace's .py bricks: the catalogue's Python
  pythonRuntime(): RuntimeEnvironmentId {
    const python = this.runtimes.list(create(RuntimeEnvironmentIdSchema, { org: '*', bucket: '*', name: '*' })).find(({ language }) => language === 'python');
    return clone(RuntimeEnvironmentIdSchema, python?.id ?? PYODIDE_PYTHON.id!);
  }

  // A stored object as its message, or undefined when it isn't there or is another type
  async stored<Desc extends DescMessage>(schema: Desc, type: string, id: string): Promise<MessageShape<Desc> | undefined> {
    try {
      return stored(schema, type, (await this.store.get(type, id)).object);
    } catch (err) {
      if (err instanceof RpcError && err.code === Code.NOT_FOUND) {
        return undefined;
      }
      throw err;
    }
  }

  catalogue(): Map<string, RuntimeDescriptor> {
    const all = this.runtimes.list(create(RuntimeEnvironmentIdSchema, { org: '*', bucket: '*', name: '*' }));
    return new Map(all.map((runtime) => [runtimeKey(runtime.id), runtime]));
  }

  async existing(): Promise<Existing> {
    const [dagboards, functions, data, userSettings, appearances, widgets] = await Promise.all([
      this.store.list(DAGBOARD), this.registry.temporaryBricks(), this.store.dataPaths(), this.store.list(USER_SETTINGS), this.store.list(APPEARANCE),
      this.widgets.stored(),
    ]);
    return {
      dagboards: new Set(dagboards.map(({ id }) => id)),
      functions: new Set(functions.map(({ functionId }) => functionId)),
      data: new Set(data),
      settings: new Set([...userSettings, ...appearances].map(({ type, id }) => settingKey(type, id))),
      widgets: new Set(widgets.map(({ record }) => record.name)),
    };
  }

  // The runtimes the bundle uses that the catalogue doesn't have, and the bricks its dagboards
  // use that neither the bundle, with the git libraries' commits it carries, the workspace nor the library has
  async missing(bundle: ReadBundle, existing: Existing): Promise<Pick<BundleImport, 'missingRuntimes' | 'missingBricks'>> {
    const catalogue = this.catalogue();
    const runtimes = new Map<string, RuntimeEnvironmentIdJson>();
    for (const id of [...bundle.runtimes.map((runtime) => runtime.id), ...bundle.functions.map(({ info }) => info.metadata?.runtimeEnvId)]) {
      if (id !== undefined && !catalogue.has(runtimeKey(id))) {
        runtimes.set(runtimeKey(id), toJson(RuntimeEnvironmentIdSchema, id));
      }
    }
    const bundled = new Set(bundle.functions.map(({ id }) => id));
    const commits = new Set(carried(bundle).map(({ repo, commit }) => `${repo}@${commit}`));
    // A repo's bricks without metadata run in the catalogue's Python, which it has
    const bricks = new Set<string>();
    for (const id of new Set(bundle.dagboards.flatMap(({ dagboard }) => bricksOf(dagboard)))) {
      const git = gitReference(id);
      if (git !== undefined && commits.has(`${git.repo.toLowerCase()}@${git.commit}`)) {
        continue;
      }
      if (!bundled.has(id) && !existing.functions.has(id) && !(await this.registry.get(id).then(() => true, () => false))) {
        bricks.add(id);
      }
    }
    return {
      missingRuntimes: [...runtimes.keys()].sort(compare).map((key) => runtimes.get(key)!),
      missingBricks: [...bricks].sort(compare),
    };
  }
}

export const ids = (): BundleIds => ({ dagboards: [], functions: [], data: [], settings: [] });

// A temporary brick's id, `_private/<name>`
export const PRIVATE = /^_private\/[^/]+$/;

/** The names of the workspace's bricks a dagboard uses, `<name>` of `_private/<name>`. */
export const workspaceBricks = (dagboard: Dagboard): string[] => bricksOf(dagboard).filter((id) => PRIVATE.test(id)).map((id) => id.slice('_private/'.length));

/** The hashes of the bricks named, those `hashes` has. */
export const pick = (hashes: ReadonlyMap<string, string>, names: string[]): Record<string, string> =>
  Object.fromEntries(names.filter((name) => hashes.has(name)).sort(compare).map((name) => [name, hashes.get(name)!]));

/** A record's `widgets` and `widgetFiles`: the hashes of the installed widgets the dagboard uses, and of their files, by type, as `hashes` gives them, or nothing when it uses none. */
export function widgetsOf(hashes: ReadonlyMap<string, WidgetHashes>, dagboard: Dagboard): Pick<SourceRecord, 'widgets' | 'widgetFiles'> {
  const types = [...new Set(widgetTypesOf(dagboard))].filter((type) => hashes.has(type)).sort(compare);
  return types.length > 0
    ? {
      widgets: Object.fromEntries(types.map((type) => [type, hashes.get(type)!.sha256])),
      widgetFiles: Object.fromEntries(types.map((type) => [type, { ...hashes.get(type)!.files }])),
    }
    : {};
}

/** A dagboard's source as source() answers it: with the bricks and widgets another import changed, as `hashes` and `types` give the workspace's now, and those widgets' files. */
export function sourceOf(
  id: string, record: SourceRecord, dagboard: Dagboard, sources: Sources, hashes: ReadonlyMap<string, string>, types: ReadonlyMap<string, WidgetHashes>,
): DagboardSource {
  const changedTypes = changedWidgets(id, widgetTypesOf(dagboard), sources, types);
  return dagboardSource(id, record, changedBricks(id, workspaceBricks(dagboard), sources, hashes), changedTypes, changedWidgetFiles(record, changedTypes, types));
}

// A file an update changes, with what it writes: the source's dagboard, brick or data file, unless
// kept, or a widget, with the files it changes
export type Change = UpdatedFile & {
  dagboard?: BundleDagboard; brick?: BundleFunction; data?: DataFile; widget?: ReadBundle['widgets'][number]; files?: WidgetFileChange[];
};

// One of a widget's files that an update changes
type WidgetFileChange = Pick<UpdatedFile, 'path' | 'change' | 'text' | 'diff'>;

// A widget's files, by path, as text, in `widgets/<type>/`
export const widgetTexts = (pkg: WidgetPackage): Map<string, string> =>
  new Map([...ownWidgetFiles(pkg)].map(([path, bytes]) => [path, decode(path, bytes)]));

// The files of a widget that differ from the workspace's version, `ours`, to the source's, in path order
export function widgetChanges(ours: WidgetPackage | undefined, theirs: WidgetPackage): WidgetFileChange[] {
  const before = ours === undefined ? new Map<string, string>() : widgetTexts(ours);
  const after = widgetTexts(theirs);
  return [...new Set([...before.keys(), ...after.keys()])].sort(compare).flatMap((path) => {
    const [was, is] = [before.get(path), after.get(path)];
    if (was === is) {
      return [];
    }
    const change = was === undefined ? 'added' : is === undefined ? 'removed' : 'changed';
    return [{ path, change, ...(is !== undefined && { text: is }), diff: unifiedDiff(path, was, is) }];
  });
}

// The hashes of a bundle's bricks' code, by name, of its data files, by path, and of its widgets'
// files, by name, as a pin has them
interface BundleHashes {
  bricks: Map<string, string>;
  data: Map<string, string>;
  widgets: Map<string, string>;
}

export async function sourceHashes(bundle: Pick<ReadBundle, 'functions' | 'data' | 'widgets'>): Promise<BundleHashes> {
  const bricks = new Map<string, string>();
  for (const { id, info } of bundle.functions) {
    if (PRIVATE.test(id)) {
      bricks.set(id.slice('_private/'.length), await codeHash(info.code));
    }
  }
  return {
    bricks,
    data: new Map(await Promise.all(bundle.data.map(async ({ path, bytes }) => [path, await sha256(bytes)] as const))),
    widgets: new Map(await Promise.all(bundle.widgets.map(async ({ pin, pkg }) => [pin.name, await widgetFilesSha256(pkg)] as const))),
  };
}

/** What a source has of one of its dagboards, for the pin of its source, with the widget packages it carries, if any. */
export async function pinOf(dagboard: BundleDagboard, { bricks, data, widgets }: BundleHashes): Promise<SourcePin> {
  return {
    bricks: pick(bricks, workspaceBricks(dagboard.dagboard)),
    dagboard: await dagboardHash(dagboard),
    data: Object.fromEntries([...data].sort(([a], [b]) => compare(a, b))),
    ...(widgets.size > 0 && { widgets: Object.fromEntries([...widgets].sort(([a], [b]) => compare(a, b))) }),
  };
}

/**
 * A dagboard's SHA-256, in base64, with its description, icon and tags: the same for the same
 * dagboard, as the workspace keeps it and as a source has it.
 */
export function dagboardHash({ dagboard, searchMetadata }: Pick<BundleDagboard, 'dagboard' | 'searchMetadata'>): Promise<string> {
  const singleValue = Object.entries(searchMetadata?.singleValue ?? {}).filter(([, value]) => value !== '');
  const multiValue = Object.entries(searchMetadata?.multiValue ?? {}).filter(([, { items }]) => items.length > 0);
  return sha256(canonicalJson({
    dagboard: toJson(DagboardSchema, dagboard),
    singleValue: Object.fromEntries(singleValue),
    multiValue: Object.fromEntries(multiValue.map(([key, { items }]) => [key, items])),
  }));
}

/** The top-level Python modules that files give, by their paths, as bridge_core.scan's local_modules() reads them. */
export function topModules(paths: string[]): string[] {
  const modules = new Set<string>();
  for (const path of paths) {
    const parts = path.split('/');
    if (parts.length > 1 && parts[0] === 'src') {
      parts.shift();
    }
    const top = parts.length === 1 ? parts[0]!.replace(/\.py$/, '') : parts[0]!;
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(top)) {
      modules.add(top);
    }
  }
  return [...modules].sort(compare);
}

/** A brick with the runtime its metadata would have once read, for checks that don't read it. */
export const withRuntime = (info: FunctionInfo, runtimeEnvId: RuntimeEnvironmentId): FunctionInfo =>
  info.metadata === undefined ? create(FunctionInfoSchema, { code: info.code, metadata: { runtimeEnvId } }) : info;

/** A dagboard's file, as the repo layout writes it, or its JSON when format dgb/1 can't hold it. */
export function dgbText(dagboard: BundleDagboard, ids: ReturnType<typeof repoBrickIds>): string {
  try {
    return new TextDecoder().decode(dgbFile(dagboard, ids));
  } catch {
    return `${JSON.stringify(toJson(DagboardSchema, dagboard.dagboard), null, 2)}\n`;
  }
}

export const settingKey = (type: string, id: string) => `${type}\0${id}`;

/** The user's settings with the browser's styles taken from `own`, the workspace's, or left out. */
export function withBrowserStyles(settings: UserSettings, own?: UserSettings): UserSettings {
  const result = clone(UserSettingsSchema, settings);
  const styles = { ...result.siteAppearance?.styles };
  const ownStyles = own?.siteAppearance?.styles ?? {};
  for (const name of BROWSER_STYLES) {
    delete styles[name];
    if (Object.hasOwn(ownStyles, name)) {
      styles[name] = ownStyles[name];
    }
  }
  if (result.siteAppearance?.styles !== undefined || Object.keys(styles).length > 0) {
    result.siteAppearance ??= create(AppearanceSchema);
    result.siteAppearance.styles = styles;
  }
  return result;
}

/** The workspace's library the user's settings name, when they name one. */
export const libraryStyle = (settings: UserSettings | undefined): string | undefined => {
  const name = settings?.siteAppearance?.styles?.[LIBRARY_STYLE];
  return typeof name === 'string' ? name : undefined;
};

/** The user's settings naming `library` as the workspace's, or none, the default, when it's that or undefined. */
export function withLibrary(settings: UserSettings, library: string | undefined): UserSettings {
  const result = clone(UserSettingsSchema, settings);
  const styles = { ...result.siteAppearance?.styles };
  delete styles[LIBRARY_STYLE];
  if (library !== undefined && library !== WORKSPACE_LIBRARY) {
    styles[LIBRARY_STYLE] = library;
  }
  if (result.siteAppearance?.styles !== undefined || Object.keys(styles).length > 0) {
    result.siteAppearance ??= create(AppearanceSchema);
    result.siteAppearance.styles = styles;
  }
  return result;
}

/** A stored object as its message: undefined when it's another type, and empty when the save had none. */
export function stored<Desc extends DescMessage>(schema: Desc, type: string, object: JsonObject | null): MessageShape<Desc> | undefined {
  if (object === null) {
    return create(schema);
  }
  const { '@type': typeUrl, ...fields } = object;
  if (typeof typeUrl !== 'string' || typeUrl.slice(typeUrl.lastIndexOf('/') + 1) !== type) {
    return undefined;
  }
  return fromGatewayJson(schema, fields);
}

/** A message as the store saves it: a google.protobuf.Any in the gateway's JSON. */
export const any = <Desc extends DescMessage>(schema: Desc, type: string, message: MessageShape<Desc>): JsonObject =>
  ({ '@type': type, ...(toGatewayJson(schema, message) as JsonObject) });
