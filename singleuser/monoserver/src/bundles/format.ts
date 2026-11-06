// Bundle format 1: a workspace, or some of its dagboards, as one zip. Export
// writes format 3 (repo.ts), and the samples are still packed in this one, which import reads.
//
//   manifest.json          the format version, the edition and build, the runtime lock, and an
//                          entry per dagboard and brick with its id and file
//   dagboards/<id>.json    {"id", "dagboard"}: a mq.dagboard.Dagboard in protojson
//   functions/<id>.json    {"id", "functionInfo"}: a temporary brick's mq.faasd.FunctionInfo, its
//                          code and metadata. Library bricks stay ids in the dagboards, and their
//                          package is in the runtime lock
//   snapshots/<id>.json    {"id", "dagResults"}: a dagboard's last mq.dag.DagResults, under its id
//   settings/user.json     {"id", "userSettings"}: the user's mq.settings.UserSettings
//   settings/appearance.json
//                          {"id", "appearance"}: the mq.settings.Appearance. Only a workspace's
//                          bundle has settings, each named in the manifest's optional `settings`
//   data/<path>            files kept as bytes, unchanged
//
// File names come from ids (fileName), but the id inside each file is the one that counts: a
// file's name is never read as an id, and the manifest must name each file by the id it holds.
// The same contents always give the same bytes (files.ts). There's no IndexedDB or router here, so
// the format can move to common/ when the enterprise importer needs it.

import { fromJson, toJson, type DescMessage, type JsonObject, type JsonValue, type MessageShape } from '@bufbuild/protobuf';
import type { BundleSearchMetadata } from '@microquant/contracts/bundles';
import { displayText } from '@microquant/contracts/names';
import { PYPROJECT } from '@microquant/contracts/repo-layout';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { isStoredLibraryBrick } from '@microquant/contracts/sources';
import { DagResultsSchema, type DagResults } from '@microquant/contracts/shared/dag';
import { DagboardSchema, type Dagboard, type InputPanel, type OutputPanel } from '@microquant/contracts/shared/dagboard';
import { FunctionInfoSchema, type FunctionInfo } from '@microquant/contracts/shared/faasd';
import { RuntimeDescriptorSchema, type RuntimeDescriptor, type RuntimeEnvironmentId } from '@microquant/contracts/shared/runtime';
import { AppearanceSchema, UserSettingsSchema, type Appearance, type UserSettings } from '@microquant/contracts/shared/settings';
import { messageOf } from '../errors.ts';
import { isObject } from '../json.ts';
import { canonicalJson, compare, fileName, invalid, parseJson, unzip, zip } from './files.ts';

/** The format version this edition writes, and the newest it reads. */
export const FORMAT_VERSION = 1;

/** The edition that writes bundles here. */
export const EDITION = 'single-user';

export const MANIFEST = 'manifest.json';

/** What every format version keeps in its manifest. */
export interface BundleHeader {
  formatVersion: number;
  edition: string;
  /** The build that wrote the bundle. */
  build: string;
}

export interface BundleDagboard {
  id: string;
  dagboard: Dagboard;
  /** What listings show of it: its description, icon and tags. Its title is its id. */
  searchMetadata: BundleSearchMetadata | null;
  /** The results it last computed, for an instant first render. */
  snapshot?: DagResults;
}

/** A temporary brick, `_private/<name>`, with its code and metadata. */
export interface BundleFunction {
  id: string;
  info: FunctionInfo;
}

export interface BundleData {
  /** Its path in `data/`. */
  path: string;
  bytes: Uint8Array;
}

/** The settings a bundle can hold, at most one of each, with the id each is kept under. */
export interface BundleSettings {
  /** The user's settings. */
  user?: { id: string; userSettings: UserSettings };
  /** The app's look. */
  appearance?: { id: string; appearance: Appearance };
}

export interface Bundle extends BundleHeader {
  /** The runtime lock: each runtime the bricks and dagboards use. */
  runtimes: RuntimeDescriptor[];
  dagboards: BundleDagboard[];
  functions: BundleFunction[];
  data: BundleData[];
  settings: BundleSettings;
}

/**
 * What a bundle is written from: the format version is this one's, the edition single-user unless
 * named, and no settings unless given.
 */
export type BundleContents = Omit<Bundle, 'formatVersion' | 'edition' | 'settings'> & { edition?: string; settings?: BundleSettings };

/** The settings' object types. */
export const USER_SETTINGS = UserSettingsSchema.typeName;
export const APPEARANCE = AppearanceSchema.typeName;

const DAGBOARDS = 'dagboards/';
const FUNCTIONS = 'functions/';
const SNAPSHOTS = 'snapshots/';
const SETTINGS = 'settings/';
const DATA = 'data/';

/** Where a bundle keeps each of its parts, from its id or its data file's path. */
export const dagboardPath = (id: string): string => `${DAGBOARDS}${fileName(id)}.json`;
const snapshotPath = (id: string): string => `${SNAPSHOTS}${fileName(id)}.json`;
const functionPath = (id: string): string => `${FUNCTIONS}${fileName(id)}.json`;
const USER_SETTINGS_PATH = `${SETTINGS}user.json`;
const APPEARANCE_PATH = `${SETTINGS}appearance.json`;
const dataPath = (path: string): string => `${DATA}${path}`;

/** One of a bundle's files, as what it holds: a dagboard, a snapshot, a brick, a setting or a data file. */
export type BundlePart =
  | { kind: 'dagboard'; id: string; dagboard: Dagboard }
  | { kind: 'snapshot'; id: string; snapshot: DagResults }
  | { kind: 'function'; id: string; info: FunctionInfo }
  | { kind: 'user'; id: string; userSettings: UserSettings }
  | { kind: 'appearance'; id: string; appearance: Appearance }
  | { kind: 'data'; path: string; bytes: Uint8Array };

/** What a manifest names: the dagboards, with whether each has a snapshot, the bricks and the settings, each in id or type order. */
interface ManifestContents {
  edition?: string;
  build: string;
  runtimes: RuntimeDescriptor[];
  dagboards: { id: string; searchMetadata: BundleSearchMetadata | null; snapshot: boolean }[];
  functions: string[];
  settings: { type: string; id: string }[];
}

/**
 * Writes a bundle. Dagboards and bricks are in id order, the runtimes in id order, the settings in
 * type order, and the data in path order, so the same contents give the same bytes. A bundle
 * without settings has no `settings` in its manifest. Throws INVALID_ARGUMENT for contents that
 * readBundle would refuse.
 */
export function writeBundle({ edition = EDITION, build, runtimes, dagboards, functions, data, settings = {} }: BundleContents): Uint8Array {
  const files = new Map<string, Uint8Array>();
  const add = (part: BundlePart) => {
    const { path, bytes } = partFile(part);
    files.set(path, bytes);
  };
  const ids = new Set<string>();
  const unique = (id: string, what: string) => {
    if (ids.has(`${what}\0${id}`)) {
      throw invalid(`the bundle has two ${what}s ${JSON.stringify(id)}`);
    }
    ids.add(`${what}\0${id}`);
  };

  for (const { id, dagboard, snapshot } of dagboards) {
    add({ kind: 'dagboard', id, dagboard });
    unique(id, 'dagboard');
    if (snapshot !== undefined) {
      add({ kind: 'snapshot', id, snapshot });
    }
  }
  for (const { id, info } of functions) {
    add({ kind: 'function', id, info });
    unique(id, 'brick');
  }
  if (settings.appearance !== undefined) {
    add({ kind: 'appearance', ...settings.appearance });
  }
  if (settings.user !== undefined) {
    add({ kind: 'user', ...settings.user });
  }
  for (const { path, bytes } of data) {
    add({ kind: 'data', path, bytes });
    unique(path, 'data file');
  }
  files.set(MANIFEST, manifestFile({
    edition,
    build,
    runtimes,
    dagboards: dagboards.map(({ id, searchMetadata, snapshot }) => ({ id, searchMetadata, snapshot: snapshot !== undefined })),
    functions: functions.map(({ id }) => id),
    settings: settingsOf(settings),
  }));
  return zip(files);
}

/** A part's file, its path and bytes, as writeBundle writes it. Throws INVALID_ARGUMENT for a part that readBundle would refuse. */
export function partFile(part: BundlePart): { path: string; bytes: Uint8Array } {
  switch (part.kind) {
    case 'dagboard':
      checkId(part.id, 'dagboard');
      return { path: dagboardPath(part.id), bytes: canonicalJson({ id: part.id, dagboard: toJson(DagboardSchema, part.dagboard) }) };
    case 'snapshot':
      checkId(part.id, 'dagboard');
      return { path: snapshotPath(part.id), bytes: canonicalJson({ id: part.id, dagResults: toJson(DagResultsSchema, part.snapshot) }) };
    case 'function':
      checkBrickId(part.id, 'the bundle');
      checkRuntime(part.id, part.info, 'the bundle');
      return { path: functionPath(part.id), bytes: canonicalJson({ id: part.id, functionInfo: toJson(FunctionInfoSchema, part.info) }) };
    case 'user':
      checkId(part.id, 'setting');
      return { path: USER_SETTINGS_PATH, bytes: canonicalJson({ id: part.id, userSettings: toJson(UserSettingsSchema, part.userSettings) }) };
    case 'appearance':
      checkId(part.id, 'setting');
      return { path: APPEARANCE_PATH, bytes: canonicalJson({ id: part.id, appearance: toJson(AppearanceSchema, part.appearance) }) };
    case 'data':
      checkDataPath(part.path);
      return { path: dataPath(part.path), bytes: part.bytes };
  }
}

/**
 * A manifest, as writeBundle writes it: its entries in id order, the runtimes in id order, the
 * settings in type order, and no `settings` without any. Throws INVALID_ARGUMENT for two runtimes
 * with one id.
 */
function manifestFile({ edition = EDITION, build, runtimes, dagboards, functions, settings }: ManifestContents): Uint8Array {
  const keys = new Set<string>();
  const lock = [...runtimes].sort((a, b) => compare(runtimeKey(a.id), runtimeKey(b.id))).map((runtime) => {
    if (keys.has(runtimeKey(runtime.id))) {
      throw invalid(`the bundle has two runtimes ${JSON.stringify(runtimeKey(runtime.id))}`);
    }
    keys.add(runtimeKey(runtime.id));
    return toJson(RuntimeDescriptorSchema, runtime);
  });
  const dagboardEntries = [...dagboards].sort((a, b) => compare(a.id, b.id)).map(({ id, searchMetadata, snapshot }) => ({
    id, file: dagboardPath(id), searchMetadata: searchMetadata ?? null, ...(snapshot && { snapshot: snapshotPath(id) }),
  }));
  const functionEntries = [...functions].sort(compare).map((id) => ({ id, file: functionPath(id) }));
  const settingEntries = [...settings].sort((a, b) => compare(a.type, b.type))
    .map(({ type, id }) => ({ type, id, file: type === USER_SETTINGS ? USER_SETTINGS_PATH : APPEARANCE_PATH }));
  return canonicalJson({
    formatVersion: FORMAT_VERSION, edition, build, runtimes: lock, dagboards: dagboardEntries, functions: functionEntries,
    ...(settingEntries.length > 0 && { settings: settingEntries }),
  });
}

/**
 * Reads one of a bundle's files by its path, with what readBundle checks of it, and that its name is
 * the one its id gives: undefined for a path that holds no part, such as the manifest's. Throws
 * INVALID_ARGUMENT for a file that can't be read.
 */
export function readPart(path: string, bytes: Uint8Array): BundlePart | undefined {
  if (path.startsWith(DATA)) {
    checkDataPath(path.slice(DATA.length));
    return { kind: 'data', path: path.slice(DATA.length), bytes };
  }
  const kind = path.startsWith(DAGBOARDS) ? 'dagboard' : path.startsWith(SNAPSHOTS) ? 'snapshot' : path.startsWith(FUNCTIONS) ? 'function'
    : path === USER_SETTINGS_PATH ? 'user' : path === APPEARANCE_PATH ? 'appearance' : undefined;
  if (kind === undefined) {
    return undefined;
  }
  const fields = new Fields(parseJson(path, bytes), path);
  const id = fields.string('id');
  const read = <Desc extends DescMessage>(schema: Desc, field: string) => readMessage(schema, fields.value(field), `${path}: ${field}`);
  let part: BundlePart;
  switch (kind) {
    case 'dagboard':
      checkId(id, 'dagboard', path);
      part = { kind, id, dagboard: read(DagboardSchema, 'dagboard') };
      break;
    case 'snapshot':
      checkId(id, 'dagboard', path);
      part = { kind, id, snapshot: read(DagResultsSchema, 'dagResults') };
      break;
    case 'function':
      checkBrickId(id, path);
      part = { kind, id, info: read(FunctionInfoSchema, 'functionInfo') };
      checkRuntime(id, part.info, path);
      break;
    case 'user':
      checkId(id, 'setting', path);
      part = { kind, id, userSettings: read(UserSettingsSchema, 'userSettings') };
      break;
    case 'appearance':
      checkId(id, 'setting', path);
      part = { kind, id, appearance: read(AppearanceSchema, 'appearance') };
      break;
  }
  const own = partFile(part).path;
  if (own !== path) {
    throw invalid(`${path} holds ${JSON.stringify(id)}, whose file is ${own}`);
  }
  return part;
}

/**
 * The search metadata a manifest gives each of its dagboards, by id, leaving out the entries it
 * can't read. Throws INVALID_ARGUMENT for a manifest that isn't one, and FAILED_PRECONDITION for a
 * newer format version than this one.
 */
export function manifestSearchMetadata(bytes: Uint8Array): Map<string, BundleSearchMetadata | null> {
  const manifest = parseJson(MANIFEST, bytes);
  const { formatVersion } = header(manifest);
  if (formatVersion > FORMAT_VERSION) {
    throw new RpcError(Code.FAILED_PRECONDITION, `the bundle has format version ${formatVersion}, and this app reads up to ${FORMAT_VERSION}`);
  }
  const metadata = new Map<string, BundleSearchMetadata | null>();
  new Fields(manifest, MANIFEST).list('dagboards').forEach((json, i) => {
    const where = `${MANIFEST}: dagboards[${i}]`;
    try {
      const entry = new Fields(json, where);
      metadata.set(entry.string('id'), readSearchMetadata(entry.value('searchMetadata'), `${where}: searchMetadata`));
    } catch {
      // Left out, as an entry that isn't there
    }
  });
  return metadata;
}

/**
 * Reads a bundle's header from its manifest, whatever its format version, inflating nothing
 * else. Throws INVALID_ARGUMENT for bytes that aren't a zip, or a manifest without a version.
 */
export function peekBundle(bytes: Uint8Array): BundleHeader {
  return peekBundleFiles(unzip(bytes, (path) => path === MANIFEST));
}

/** A bundle's header, as peekBundle reads it, from its files. */
export function peekBundleFiles(files: Map<string, Uint8Array>): BundleHeader {
  return header(manifestOf(files));
}

/**
 * Reads a bundle. Throws FAILED_PRECONDITION for a newer format version than this one, and
 * INVALID_ARGUMENT for a malformed zip, manifest or file, or a brick whose id isn't
 * `_private/<name>`. A setting of a type this app doesn't know is left out, as unknown manifest
 * fields are.
 */
export function readBundle(bytes: Uint8Array): Bundle {
  return readBundleFiles(unzip(bytes));
}

/** A bundle, as readBundle reads it, from its files. */
export function readBundleFiles(files: Map<string, Uint8Array>): Bundle {
  const manifest = manifestOf(files);
  const { formatVersion } = header(manifest);
  if (formatVersion > FORMAT_VERSION) {
    throw new RpcError(Code.FAILED_PRECONDITION, `the bundle has format version ${formatVersion}, and this app reads up to ${FORMAT_VERSION}`);
  }
  const fields = new Fields(manifest, MANIFEST);
  const named = new Set<string>();
  // A file the manifest names, read once
  const file = (path: string, folder: string, where: string): Fields => {
    if (!path.startsWith(folder) || !path.endsWith('.json')) {
      throw invalid(`${where}: ${JSON.stringify(path)} isn't a ${folder}*.json file`);
    }
    if (named.has(path)) {
      throw invalid(`${where}: ${path} is named twice`);
    }
    named.add(path);
    const json = files.get(path);
    if (json === undefined) {
      throw invalid(`${where}: the bundle has no ${path}`);
    }
    return new Fields(parseJson(path, json), path);
  };
  const ids = new Set<string>();
  const unique = (id: string, what: string, where: string) => {
    if (ids.has(`${what}\0${id}`)) {
      throw invalid(`${where}: a second ${what} ${JSON.stringify(id)}`);
    }
    ids.add(`${what}\0${id}`);
  };

  const runtimes = fields.list('runtimes').map((json, i) => {
    const where = `${MANIFEST}: runtimes[${i}]`;
    const runtime = readMessage(RuntimeDescriptorSchema, json, where);
    if (runtime.id === undefined) {
      throw invalid(`${where} has no id`);
    }
    unique(runtimeKey(runtime.id), 'runtime', where);
    return runtime;
  });
  const dagboards = fields.list('dagboards').map((json, i): BundleDagboard => {
    const where = `${MANIFEST}: dagboards[${i}]`;
    const entry = new Fields(json, where);
    const id = entry.string('id');
    checkId(id, 'dagboard', where);
    unique(id, 'dagboard', where);
    const content = file(entry.string('file'), DAGBOARDS, where);
    content.sameId(id);
    const dagboard: BundleDagboard = {
      id,
      dagboard: readMessage(DagboardSchema, content.value('dagboard'), `${content.where}: dagboard`),
      searchMetadata: readSearchMetadata(entry.value('searchMetadata'), `${where}: searchMetadata`),
    };
    const snapshot = entry.value('snapshot');
    if (snapshot !== undefined && snapshot !== null) {
      if (typeof snapshot !== 'string') {
        throw invalid(`${where}: snapshot must be a file name`);
      }
      const results = file(snapshot, SNAPSHOTS, where);
      results.sameId(id);
      dagboard.snapshot = readMessage(DagResultsSchema, results.value('dagResults'), `${results.where}: dagResults`);
    }
    return dagboard;
  });
  const functions = fields.list('functions').map((json, i): BundleFunction => {
    const where = `${MANIFEST}: functions[${i}]`;
    const entry = new Fields(json, where);
    const id = entry.string('id');
    checkBrickId(id, where);
    unique(id, 'brick', where);
    const content = file(entry.string('file'), FUNCTIONS, where);
    content.sameId(id);
    const info = readMessage(FunctionInfoSchema, content.value('functionInfo'), `${content.where}: functionInfo`);
    checkRuntime(id, info, where);
    return { id, info };
  });
  const settings: BundleSettings = {};
  fields.list('settings').forEach((json, i) => {
    const where = `${MANIFEST}: settings[${i}]`;
    const entry = new Fields(json, where);
    const type = entry.string('type');
    const id = entry.string('id');
    checkId(id, 'setting', where);
    // A known type's file, which must hold the id
    const content = (): Fields => {
      unique(type, 'setting', where);
      const named = file(entry.string('file'), SETTINGS, where);
      named.sameId(id);
      return named;
    };
    if (type === USER_SETTINGS) {
      const user = content();
      settings.user = { id, userSettings: readMessage(UserSettingsSchema, user.value('userSettings'), `${user.where}: userSettings`) };
    } else if (type === APPEARANCE) {
      const appearance = content();
      settings.appearance = { id, appearance: readMessage(AppearanceSchema, appearance.value('appearance'), `${appearance.where}: appearance`) };
    }
  });
  const data: BundleData[] = [];
  for (const [path, bytes] of [...files].sort(([a], [b]) => compare(a, b))) {
    if (path.startsWith(DATA)) {
      checkDataPath(path.slice(DATA.length));
      data.push({ path: path.slice(DATA.length), bytes });
    }
  }
  return {
    ...header(manifest), edition: fields.string('edition'), build: fields.string('build'), runtimes, dagboards, functions, data, settings,
  };
}

/** The settings' types and ids, in type order, as the manifest and the preview list them. */
export const settingsOf = ({ user, appearance }: BundleSettings): { type: string; id: string }[] => [
  ...(appearance === undefined ? [] : [{ type: APPEARANCE, id: appearance.id }]),
  ...(user === undefined ? [] : [{ type: USER_SETTINGS, id: user.id }]),
];

/** The brick ids a dagboard's function nodes name. */
export function bricksOf(dagboard: Dagboard): string[] {
  const ids = new Set<string>();
  for (const node of Object.values(dagboard.dag?.nodes ?? {})) {
    if (node.union.case === 'function') {
      ids.add(node.union.value.functionId);
    }
  }
  return [...ids];
}

/** The types of the widgets in every panel of a dagboard, its tabs', output panels' and modals' included, such as `Line Chart`. */
export function widgetTypesOf(dagboard: Dagboard): string[] {
  const types = new Set<string>();
  const inputs = (panel: InputPanel | undefined) => panel?.inputWidgets.forEach(({ widget }) => widget && types.add(widget.widgetSubtype));
  const outputs = (panel: OutputPanel) => {
    inputs(panel.inputPanel);
    panel.visualizationWidgets.forEach(({ widget, inputPanel }) => {
      if (widget) {
        types.add(widget.widgetSubtype);
      }
      inputs(inputPanel);
    });
  };
  inputs(dagboard.inputPanel);
  dagboard.tabs.forEach((tab) => {
    inputs(tab.inputPanel);
    tab.outputPanels.forEach(outputs);
  });
  dagboard.modals.forEach(outputs);
  types.delete('');
  return [...types];
}

/** A runtime's id as one string, to compare and sort by. */
export const runtimeKey = (id: RuntimeEnvironmentId | undefined): string => JSON.stringify([id?.org ?? '', id?.bucket ?? '', id?.name ?? '']);

function manifestOf(files: Map<string, Uint8Array>): JsonValue {
  const manifest = files.get(MANIFEST);
  if (manifest === undefined) {
    // Neither a repo, which a backup is, nor a format 1 bundle: say what a backup has
    throw invalid(`the zip has no ${PYPROJECT} at its top, as a backup that Export workspace writes has, nor the ${MANIFEST} of an older bundle`);
  }
  return parseJson(MANIFEST, manifest);
}

function header(manifest: JsonValue): BundleHeader {
  const fields = new Fields(manifest, MANIFEST);
  const formatVersion = fields.value('formatVersion');
  if (typeof formatVersion !== 'number' || !Number.isSafeInteger(formatVersion) || formatVersion < 1) {
    throw invalid(`${MANIFEST}: formatVersion must be a whole number from 1`);
  }
  const text = (name: string) => {
    const value = fields.value(name);
    return typeof value === 'string' ? value : '';
  };
  return { formatVersion, edition: text('edition'), build: text('build') };
}

// Ids the object store keeps as they are: sos trims spaces, and a file name needs whole characters
function checkId(id: string, what: string, where = 'the bundle'): void {
  if (id === '' || id !== id.replace(/^ +| +$/g, '')) {
    throw invalid(`${where}: a ${what} id must be non-empty, without spaces at its ends: ${JSON.stringify(id)}`);
  }
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(id)) {
    throw invalid(`${where}: a ${what} id must be well-formed Unicode`);
  }
}

// Only temporary bricks are copied
function checkBrickId(id: string, where: string): void {
  if (isStoredLibraryBrick(id)) {
    throw invalid(`${where}: ${displayText(id)} is one of the app's built-in bricks, which bundles name but don't copy`);
  }
  if (!/^_private\/[^/]+$/.test(id)) {
    throw invalid(`${where}: ${JSON.stringify(displayText(id))} isn't a brick id: a bundle's bricks are your own, or the app's built-ins`);
  }
  checkId(id.slice('_private/'.length), 'brick', where);
}

// Every brick names the runtime it runs in
function checkRuntime(id: string, info: FunctionInfo, where: string): void {
  if (info.metadata?.runtimeEnvId === undefined) {
    throw invalid(`${where}: the brick ${id} has no runtime_env_id`);
  }
}

// A relative path whose every part is a name, so extracting the zip writes inside its folder
function checkDataPath(path: string): void {
  if (path.split('/').some((part) => part === '' || part === '.' || part === '..') || path.includes('\\')) {
    throw invalid(`${JSON.stringify(`${DATA}${path}`)} isn't a path inside ${DATA}`);
  }
}

/** Search metadata as a manifest gives it, with both of its maps. Throws INVALID_ARGUMENT, saying `where`, for what isn't. */
function readSearchMetadata(json: JsonValue | undefined, where: string): BundleSearchMetadata | null {
  if (json === undefined || json === null) {
    return null;
  }
  const fields = new Fields(json, where);
  const map = <T>(name: string, read: (value: JsonValue, key: string) => T): Record<string, T> => {
    const value = fields.value(name) ?? {};
    if (!isObject(value)) {
      throw invalid(`${where}.${name} must be an object`);
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, read(item, key)]));
  };
  return {
    singleValue: map('singleValue', (value, key) => {
      if (typeof value !== 'string') {
        throw invalid(`${where}.singleValue.${key} must be a string`);
      }
      return value;
    }),
    multiValue: map('multiValue', (value, key) => {
      const items = isObject(value) ? value.items ?? [] : undefined;
      if (!Array.isArray(items) || items.some((item) => typeof item !== 'string')) {
        throw invalid(`${where}.multiValue.${key} must be {"items": [strings]}`);
      }
      return { items: items as string[] };
    }),
  };
}

function readMessage<Desc extends DescMessage>(schema: Desc, json: JsonValue | undefined, where: string): MessageShape<Desc> {
  try {
    return fromJson(schema, json ?? {}, { ignoreUnknownFields: true });
  } catch (err) {
    throw invalid(`${where}: ${messageOf(err)}`);
  }
}

// A JSON object's fields, with errors that say where it is
class Fields {
  private readonly json: JsonObject;
  readonly where: string;

  constructor(json: JsonValue, where: string) {
    if (!isObject(json)) {
      throw invalid(`${where} must be a JSON object`);
    }
    this.json = json;
    this.where = where;
  }

  value(name: string): JsonValue | undefined {
    return Object.hasOwn(this.json, name) ? this.json[name] : undefined;
  }

  string(name: string): string {
    const value = this.value(name);
    if (typeof value !== 'string') {
      throw invalid(`${this.where}: ${name} must be a string`);
    }
    return value;
  }

  /** A list, or none when it's absent. */
  list(name: string): JsonValue[] {
    const value = this.value(name) ?? [];
    if (!Array.isArray(value)) {
      throw invalid(`${this.where}: ${name} must be a list`);
    }
    return value;
  }

  /** Checks that the file holds what the manifest says it does. */
  sameId(id: string): void {
    const own = this.string('id');
    if (own !== id) {
      throw invalid(`${this.where} holds ${JSON.stringify(own)}, and the manifest names it as ${JSON.stringify(id)}`);
    }
  }
}
