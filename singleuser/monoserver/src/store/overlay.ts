// A draft of the workspace: a storage driver that reads through to the workspace's
// driver and keeps its own commits in memory, so a store over it sees the workspace with the
// draft's changes, and the workspace never changes. A conversion builds its bricks and dagboard in
// a draft, and the user reviews its export before importing it. The drivers on one Overlay
// are its instances, as tabs are on one storage. A draft over EmptyDriver is a workspace of its
// own, in memory, as a sandbox keeps the bundle it opens in.

import type { Batch, CommitResult, DataFile, DriverStatus, ObjectChange, ObjectKey, ObjectRecord, StorageDriver } from './driver.ts';

// A key the draft has written, with its record, or null once the draft deleted it
interface Written {
  key: ObjectKey;
  record: ObjectRecord | null;
}

/**
 * What the drivers on a draft share: the objects it has written or deleted, by key, and its data
 * files, by path. A key once written stays the draft's, whatever the workspace does after.
 */
export class Overlay {
  objects = new Map<string, Written>();
  data = new Map<string, Uint8Array>();
  readonly drivers = new Set<OverlayDriver>();
}

export class OverlayDriver implements StorageDriver {
  private readonly workspace: StorageDriver;
  private readonly overlay: Overlay;
  private readonly listeners = new Set<(change: ObjectChange) => void>();
  // Whether it hears the other drivers' commits: from its first listener, as a BroadcastChannel opened then
  private listening = false;
  // Its watch on the workspace, from its first listener
  private unwatch?: () => void;

  /** A driver on `overlay`, a new draft by default, over the workspace that `workspace` keeps, which it never writes to or closes. */
  constructor(workspace: StorageDriver, overlay = new Overlay()) {
    this.workspace = workspace;
    this.overlay = overlay;
    overlay.drivers.add(this);
  }

  async get(type: string, id: string): Promise<ObjectRecord | undefined> {
    const written = this.overlay.objects.get(keyOf({ type, id }));
    if (written === undefined) {
      return this.workspace.get(type, id);
    }
    return written.record === null ? undefined : structuredClone(written.record);
  }

  async list(type: string): Promise<ObjectRecord[]> {
    const records = new Map((await this.workspace.list(type)).map((record) => [record.id, record]));
    for (const { key, record } of this.overlay.objects.values()) {
      if (key.type !== type) {
        continue;
      }
      if (record === null) {
        records.delete(key.id);
      } else {
        records.set(key.id, structuredClone(record));
      }
    }
    return [...records.values()].sort((a, b) => order(a.id, b.id));
  }

  async dataPaths(): Promise<string[]> {
    return [...new Set([...(await this.workspace.dataPaths()), ...this.overlay.data.keys()])].sort(order);
  }

  async dataFiles(): Promise<DataFile[]> {
    const files = new Map((await this.workspace.dataFiles()).map(({ path, bytes }) => [path, bytes]));
    this.overlay.data.forEach((bytes, path) => files.set(path, bytes.slice()));
    return [...files.keys()].sort(order).map((path) => ({ path, bytes: files.get(path)! }));
  }

  async dataFile(path: string): Promise<Uint8Array | undefined> {
    const bytes = this.overlay.data.get(path);
    return bytes === undefined ? this.workspace.dataFile(path) : bytes.slice();
  }

  async commit({ puts = [], deletes = [], data = [] }: Batch): Promise<CommitResult> {
    // Whether the workspace has each object the batch checks or deletes that the draft hasn't
    // written, read first, so that the batch then runs at once against the draft as it is then. A
    // key the draft hasn't written by then it hadn't written before the reads either.
    const keys = [...puts.filter(({ ifAbsent }) => ifAbsent).map(({ record }) => ({ type: record.type, id: record.id })), ...deletes];
    const inWorkspace = new Map<string, boolean>();
    await Promise.all(keys.filter((key) => !this.overlay.objects.has(keyOf(key))).map(async ({ type, id }) => {
      inWorkspace.set(keyOf({ type, id }), (await this.workspace.get(type, id)) !== undefined);
    }));

    // The batch runs on copies, which replace the draft's once every check has passed
    const objects = new Map(this.overlay.objects);
    const exists = (key: ObjectKey): boolean => {
      const written = objects.get(keyOf(key));
      return written === undefined ? inWorkspace.get(keyOf(key)) === true : written.record !== null;
    };
    const saved: ObjectKey[] = [];
    const deleted: ObjectKey[] = [];
    for (const { record, ifAbsent } of puts) {
      const key = { type: record.type, id: record.id };
      if (ifAbsent && exists(key)) {
        return { ok: false, failed: { check: 'absent', key } };
      }
      objects.set(keyOf(key), { key, record: structuredClone(record) });
      saved.push(key);
    }
    for (const { type, id, ifPresent } of deletes) {
      const key = { type, id };
      if (exists(key)) {
        objects.set(keyOf(key), { key, record: null });
        deleted.push(key);
      } else if (ifPresent) {
        return { ok: false, failed: { check: 'present', key } };
      }
    }
    const files = new Map(this.overlay.data);
    data.forEach(({ path, bytes }) => files.set(path, bytes.slice()));
    this.overlay.objects = objects;
    this.overlay.data = files;

    const changes: ObjectChange[] = [...saved.map((key) => ({ event: 'update' as const, ...key })), ...deleted.map((key) => ({ event: 'delete' as const, ...key }))];
    for (const driver of this.overlay.drivers) {
      if (driver !== this && driver.listening) {
        // Later, as a BroadcastChannel delivers
        changes.forEach((change) => setTimeout(() => driver.hear(change)));
      }
    }
    return { ok: true, saved, deleted };
  }

  /**
   * Hears the commits of the other drivers on the draft, and those that other instances on the
   * workspace's storage make, such as another tab's, except under a key the draft has written.
   * Like any driver's, it doesn't hear the commits of the workspace's own driver.
   */
  watch(listener: (change: ObjectChange) => void): () => void {
    this.listening = true;
    this.listeners.add(listener);
    this.unwatch ??= this.workspace.watch((change) => {
      if (!this.overlay.objects.has(keyOf(change))) {
        this.hear(change);
      }
    });
    return () => this.listeners.delete(listener);
  }

  /** Where the workspace is kept, as its driver says. */
  status(): Promise<DriverStatus> {
    return this.workspace.status();
  }

  /** Stops hearing commits and leaves the draft, but leaves the workspace's driver open. */
  close(): void {
    this.overlay.drivers.delete(this);
    this.unwatch?.();
    this.unwatch = undefined;
    this.listeners.clear();
  }

  private hear(change: ObjectChange): void {
    this.listeners.forEach((listener) => listener({ ...change }));
  }
}

/**
 * A workspace that holds nothing, for a draft of no workspace: a draft never commits to it,
 * and nothing else does, so it reads empty, hears no commits, and is kept in this browser.
 */
export class EmptyDriver implements StorageDriver {
  async get(): Promise<ObjectRecord | undefined> {
    return undefined;
  }

  async list(): Promise<ObjectRecord[]> {
    return [];
  }

  async dataPaths(): Promise<string[]> {
    return [];
  }

  async dataFiles(): Promise<DataFile[]> {
    return [];
  }

  async dataFile(): Promise<Uint8Array | undefined> {
    return undefined;
  }

  async commit(): Promise<CommitResult> {
    throw new Error('A workspace that holds nothing takes no commit: a draft over it keeps its own');
  }

  watch(): () => void {
    return () => {};
  }

  async status(): Promise<DriverStatus> {
    return { location: 'browser' };
  }

  close(): void {}
}

const keyOf = ({ type, id }: ObjectKey): string => `${type}\0${id}`;

// By UTF-16 code units, as IndexedDB compares strings
const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
