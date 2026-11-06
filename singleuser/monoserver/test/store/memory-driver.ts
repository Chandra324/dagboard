// A storage driver in memory, for tests only: it passes the driver contract without
// IndexedDB, which shows that the contract checks the seam rather than IndexedDB's habits. The
// drivers on one MemoryStorage are its tabs.

import type { Batch, CommitResult, DataFile, DriverStatus, ObjectChange, ObjectKey, ObjectRecord, StorageDriver } from '../../src/store/index.ts';

/** What the drivers on it share: the objects, by type and id, and the data files, by path. */
export class MemoryStorage {
  objects = new Map<string, ObjectRecord>();
  data = new Map<string, Uint8Array>();
  readonly drivers = new Set<MemoryDriver>();
}

export class MemoryDriver implements StorageDriver {
  private readonly storage: MemoryStorage;
  private readonly listeners = new Set<(change: ObjectChange) => void>();
  // Whether it hears the other drivers' commits: from its first listener, as a BroadcastChannel opened then
  private listening = false;

  constructor(storage: MemoryStorage) {
    this.storage = storage;
    storage.drivers.add(this);
  }

  async get(type: string, id: string): Promise<ObjectRecord | undefined> {
    const record = this.storage.objects.get(keyOf({ type, id }));
    return record && structuredClone(record);
  }

  async list(type: string): Promise<ObjectRecord[]> {
    return [...this.storage.objects.values()].filter((record) => record.type === type).sort((a, b) => order(a.id, b.id)).map((record) => structuredClone(record));
  }

  async dataPaths(): Promise<string[]> {
    return [...this.storage.data.keys()].sort(order);
  }

  async dataFiles(): Promise<DataFile[]> {
    return (await this.dataPaths()).map((path) => ({ path, bytes: this.storage.data.get(path)!.slice() }));
  }

  async dataFile(path: string): Promise<Uint8Array | undefined> {
    return this.storage.data.get(path)?.slice();
  }

  async commit({ puts = [], deletes = [], data = [] }: Batch): Promise<CommitResult> {
    // The batch runs on copies, which replace the storage's once every check has passed
    const objects = new Map(this.storage.objects);
    const saved: ObjectKey[] = [];
    const deleted: ObjectKey[] = [];
    for (const { record, ifAbsent } of puts) {
      const key = { type: record.type, id: record.id };
      if (ifAbsent && objects.has(keyOf(key))) {
        return { ok: false, failed: { check: 'absent', key } };
      }
      objects.set(keyOf(key), structuredClone(record));
      saved.push(key);
    }
    for (const { type, id, ifPresent } of deletes) {
      const key = { type, id };
      if (objects.delete(keyOf(key))) {
        deleted.push(key);
      } else if (ifPresent) {
        return { ok: false, failed: { check: 'present', key } };
      }
    }
    const files = new Map(this.storage.data);
    data.forEach(({ path, bytes }) => files.set(path, bytes.slice()));
    this.storage.objects = objects;
    this.storage.data = files;

    const changes: ObjectChange[] = [...saved.map((key) => ({ event: 'update' as const, ...key })), ...deleted.map((key) => ({ event: 'delete' as const, ...key }))];
    for (const driver of this.storage.drivers) {
      if (driver !== this && driver.listening) {
        // Later, as a BroadcastChannel delivers
        changes.forEach((change) => setTimeout(() => driver.listeners.forEach((listener) => listener({ ...change }))));
      }
    }
    return { ok: true, saved, deleted };
  }

  watch(listener: (change: ObjectChange) => void): () => void {
    this.listening = true;
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async status(): Promise<DriverStatus> {
    // The page's memory, in this browser
    return { location: 'browser' };
  }

  close(): void {
    this.storage.drivers.delete(this);
    this.listeners.clear();
  }
}

const keyOf = ({ type, id }: ObjectKey): string => `${type}\0${id}`;

// By UTF-16 code units, as IndexedDB compares strings
const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
