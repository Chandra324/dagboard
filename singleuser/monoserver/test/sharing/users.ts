// Users for the sharing tests: each one is the app in a browser of their own, with its own
// IndexedDB and what it keeps of the folder, whose router can keep the workspace in a folder.
// It runs bricks on a fake Pyodide host that knows them by their code, so a dagboard
// computes only with the code its author saved, or on the router a test gives, such as one with a
// Pyodide host. Each user calls the router's methods as the app does, and syncs only when the test
// says.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { fromJson, type JsonObject } from '@bufbuild/protobuf';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { STORAGE_STATUS, STORAGE_SYNC, STORAGE_USE_FOLDER } from '@microquant/contracts/storage';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import { ValueMapSchema } from '@microquant/contracts/shared/wire_types';
import { expect } from 'vitest';
import { createRouter, type Router } from '../../src/router.ts';
import type { FolderDriverOptions, FolderHandle, FolderStatus } from '../../src/store/index.ts';
import { brickMeta, fn, t, v, vmJson } from '../engine/builders.ts';
import { FakeHost, PYODIDE, type FakeRun } from '../hosts/fake-host.ts';
import { Lock, ManualTimers, MemoryDeviceStore } from '../store/folder-fakes.ts';

const DAGBOARDS = { org: '_root', name: '_private', objectType: 'mq.dagboard.Dagboard' };
const SNAPSHOTS = { org: '_root', name: '_private', objectType: 'mq.dag.DagResults' };
const SETTINGS = { org: '_root', name: '_private', objectType: 'mq.settings.UserSettings' };

/** The bricks' code, which the fake host runs. */
export const DOUBLE = 'def handle(x: float) -> float:\n    return 2 * x\n';
export const TRIPLE = 'def handle(x: float) -> float:\n    return 3 * x\n';
export const SQUARE = 'def handle(x: float) -> float:\n    return x * x\n';

// A brick that gives f(x)
const brick = (f: (x: number) => number): FakeRun => (inputs) => {
  const x = inputs?.items[0]?.value?.union;
  const value = x?.case === 'scalar' && x.value.union.case === 'float' ? x.value.union.value : NaN;
  return { union: { case: 'outputs', value: fromJson(ValueMapSchema, vmJson({ '': v.float(f(value)) })) } };
};

const BRICKS: Record<string, FakeRun> = { [DOUBLE]: brick((x) => 2 * x), [TRIPLE]: brick((x) => 3 * x), [SQUARE]: brick((x) => x * x) };

// A brick's metadata, as Pyodide reads it, which fails on code with git's conflict markers, as Python does
function metadataOf(code: string) {
  if (/^(<<<<<<<|=======|>>>>>>>)/m.test(code)) {
    throw new RpcError(Code.INTERNAL, 'SyntaxError: invalid syntax');
  }
  return brickMeta({ x: t.float }, { '': t.float });
}

/** A dagboard whose one node runs the workspace's brick `brick` on x, with a tab of that name. */
export const dagboardOf = (brick: string, x: number, tab = 'Main'): JsonObject => ({
  '@type': 'mq.dagboard.Dagboard',
  dag: { nodes: { 1: fn(`_private/${brick}`, { x: { type: t.float, fixture: v.float(x) } }, { '': t.float }) } },
  tabs: [{ name: tab }],
});

// A call's context: the Storage methods are called on the router itself, since a test's folder
// isn't a handle that postMessage copies, and the rest the same way, as backend-worker's would be
const CONTEXT = { metadata: {}, signal: new AbortController().signal };

let users = 0;

/**
 * A router's `folder` option for a browser of its own: its IndexedDB, a database of its own name, so
 * that its BroadcastChannel is too, what it keeps of the folder, and timers that never fire.
 */
export const ownBrowser = (): FolderDriverOptions => ({
  indexedDB: new IDBFactory(), name: `sharing-${++users}`, device: new MemoryDeviceStore(), exclusive: new Lock().run, timers: new ManualTimers(),
  observe: null, onError: () => {},
});

export class User {
  readonly name: string;
  /** The fake host that runs this user's bricks, unless the user was given a router. */
  readonly host?: FakeHost;
  private readonly router: Router;

  /** A user of the app, with the router given, whose `folder` option is `ownBrowser()`, or one on the fake host. */
  constructor(name: string, router?: Router) {
    this.name = name;
    if (router === undefined) {
      this.host = new FakeHost({ code: BRICKS, metadata: metadataOf });
      router = createRouter({ hosts: new Map([['_root.lib/pyodide', this.host]]), folder: ownBrowser() });
    }
    this.router = router;
  }

  call(method: string, body: unknown = {}): Promise<unknown> {
    return this.router.unary(method, body, CONTEXT);
  }

  /**
   * Keeps the workspace in `folder` too, as the Settings drawer's "Keep in a folder" does, which syncs
   * at once, with the folder's git history the app keeps unless `history` is false, and continues
   * that first sync once it stops for its review, as the user does, but where the folder keeps
   * another workspace, whose review asks the user which one to keep.
   */
  async keepIn(folder: FolderHandle, { history }: { history?: boolean } = {}): Promise<FolderStatus> {
    const status = await this.call(STORAGE_USE_FOLDER, { folder, ...(history !== undefined && { history }) }) as FolderStatus;
    return status.review?.first === undefined || status.review.first.another ? status : this.confirm();
  }

  /** Syncs with the folder, as the tab does a second after a save, when it's shown again, and every 30 seconds. */
  sync(): Promise<FolderStatus> {
    return this.call(STORAGE_SYNC) as Promise<FolderStatus>;
  }

  /** Syncs once the user agreed to what the status's review says the sync would delete and replace. */
  confirm(): Promise<FolderStatus> {
    return this.call(STORAGE_SYNC, { confirm: true }) as Promise<FolderStatus>;
  }

  status(): Promise<FolderStatus> {
    return this.call(STORAGE_STATUS) as Promise<FolderStatus>;
  }

  /** Saves a workspace brick, `_private/<name>`, as the brick editor does. */
  async saveBrick(name: string, code: string): Promise<void> {
    await this.call('mq.faasd.FunctionService/SaveTmpFunction', { functionCode: { functionId: `_private/${name}`, code, runtimeEnvId: PYODIDE } });
  }

  async deleteBrick(name: string): Promise<void> {
    await this.call('mq.faasd.FunctionService/DeleteTmpFunction', { functionId: `_private/${name}` });
  }

  /** A workspace brick's code, or undefined when there's no such brick. */
  async code(name: string): Promise<string | undefined> {
    return found(this.call('mq.faasd.FunctionService/GetFunction', { functionId: `_private/${name}` }).then((info) => (info as { code: string }).code));
  }

  /** The workspace's bricks, by name. */
  async bricks(): Promise<string[]> {
    const query = { org: '_root', query: '_private/.*', queryIsRegex: true };
    const { items } = await this.call('mq.faasd.FunctionService/ListFunctions', query) as { items: Record<string, unknown> };
    return Object.keys(items).map((id) => id.slice('_private/'.length)).sort();
  }

  /** Saves a dagboard, as studio does, which deletes its snapshot. */
  async saveDagboard(id: string, dagboard: JsonObject): Promise<void> {
    await this.call('mq.object_store.SimpleObjectStore/PutObject', { bucket: DAGBOARDS, objectId: id, object: dagboard });
  }

  async deleteDagboard(id: string): Promise<void> {
    await this.call('mq.object_store.SimpleObjectStore/DeleteObject', { bucket: DAGBOARDS, ref: { objectId: id } });
  }

  /** A dagboard, or undefined when there's no such dagboard. */
  async dagboard(id: string): Promise<JsonObject | undefined> {
    return found(this.call('mq.object_store.SimpleObjectStore/GetObject', { objectRef: { bucket: DAGBOARDS, ref: { objectId: id } } })
      .then((answer) => (answer as { object: JsonObject }).object));
  }

  /** The workspace's dagboards, by id. */
  async dagboards(): Promise<string[]> {
    const { items } = await this.call('mq.object_store.SimpleObjectStore/ListObjects', { bucket: DAGBOARDS }) as { items: { name: string }[] };
    return items.map(({ name }) => name);
  }

  /** A dagboard's tabs, by name. */
  async tabs(id: string): Promise<string[]> {
    return ((await this.dagboard(id))?.tabs as { name: string }[] | undefined ?? []).map(({ name }) => name);
  }

  /** Opens a dagboard and computes it, as studio does: each node's first output, or its error. */
  async compute(id: string): Promise<Record<string, unknown>> {
    const dagboard = await this.dagboard(id);
    expect(dagboard, `${this.name} has no dagboard ${id}`).toBeDefined();
    const { results } = await this.call('mq.dag.DagService/Compute', { dag: dagboard!.dag }) as DagResultsJson;
    return Object.fromEntries((results ?? []).map((r) => [r.id, r.error?.message ?? r.results?.items?.[0]?.value?.scalar?.float]));
  }

  /** Computes a dagboard and saves its results as its snapshot, as studio does once a computation ends. */
  async computeAndSave(id: string): Promise<void> {
    const dagboard = await this.dagboard(id);
    const results = await this.call('mq.dag.DagService/Compute', { dag: dagboard!.dag }) as DagResultsJson;
    await this.call('mq.object_store.SimpleObjectStore/PutObject', { bucket: SNAPSHOTS, objectId: id, object: { '@type': 'mq.dag.DagResults', ...results } });
  }

  /** Keeps these dagboards' results with them, as each dagboard's settings do, so git keeps them too. */
  async keepResults(...ids: string[]): Promise<void> {
    await this.call('mq.object_store.SimpleObjectStore/PutObject', {
      bucket: SETTINGS, objectId: 'studio.settings', object: { '@type': 'mq.settings.UserSettings', siteAppearance: { styles: { committedResults: ids } } },
    });
  }

  /** A dagboard's snapshot: each node's first output, or undefined when it has none. */
  async snapshot(id: string): Promise<Record<string, unknown> | undefined> {
    const snapshot = await found(this.call('mq.object_store.SimpleObjectStore/GetObject', { objectRef: { bucket: SNAPSHOTS, ref: { objectId: id } } })
      .then((answer) => (answer as { object: DagResultsJson }).object));
    return snapshot && Object.fromEntries((snapshot.results ?? []).map((r) => [r.id, r.results?.items?.[0]?.value?.scalar?.float]));
  }
}

// What a call answers, or undefined when it's NOT_FOUND
const found = <T>(call: Promise<T>): Promise<T | undefined> =>
  call.catch((err: unknown) => {
    if (err instanceof RpcError && err.code === Code.NOT_FOUND) {
      return undefined;
    }
    throw err;
  });
