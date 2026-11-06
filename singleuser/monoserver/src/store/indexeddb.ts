// The object store's IndexedDB driver: the workspace in the origin's `microquant`
// database (database.ts), one transaction per call, and each commit's objects announced to the
// other tabs on a BroadcastChannel.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { committed, DATA, MIGRATIONS, OBJECTS, openDatabase, settle, storageFailure, type Migration } from './database.ts';
import type { Batch, CommitResult, DataFile, DriverStatus, FailedCheck, ObjectChange, ObjectKey, ObjectRecord, StorageDriver } from './driver.ts';

/** The BroadcastChannel on which a database's commits are announced, for the other tabs' caches. */
export const changesChannel = (database: string): string => `${database}/objects`;

export interface IndexedDBDriverOptions {
  /** Where the database lives. Default: the global indexedDB. */
  indexedDB?: IDBFactory;
  /** The database's name. Default: microquant. */
  name?: string;
  /** The schema's steps. Default: MIGRATIONS. */
  migrations?: readonly Migration[];
}

// A batch's check failed, so its transaction aborts
class CheckFailed {
  readonly failed: FailedCheck;

  constructor(failed: FailedCheck) {
    this.failed = failed;
  }
}

export class IndexedDBDriver implements StorageDriver {
  private readonly factory: IDBFactory;
  private readonly name: string;
  private readonly migrations: readonly Migration[];
  private channel?: BroadcastChannel;
  private readonly listeners = new Set<(change: ObjectChange) => void>();
  private db?: Promise<IDBDatabase>;

  constructor(options: IndexedDBDriverOptions = {}) {
    this.factory = options.indexedDB ?? globalThis.indexedDB;
    this.name = options.name ?? 'microquant';
    this.migrations = options.migrations ?? MIGRATIONS;
  }

  get(type: string, id: string): Promise<ObjectRecord | undefined> {
    return this.transaction([OBJECTS], 'readonly', (tx) => settle(tx.objectStore(OBJECTS).get([type, id]) as IDBRequest<ObjectRecord | undefined>));
  }

  list(type: string): Promise<ObjectRecord[]> {
    return this.transaction([OBJECTS], 'readonly', (tx) => {
      // Arrays sort after strings, so [type, []] is past every [type, id]
      const range = IDBKeyRange.bound([type], [type, []], false, true);
      return settle(tx.objectStore(OBJECTS).getAll(range) as IDBRequest<ObjectRecord[]>);
    });
  }

  dataPaths(): Promise<string[]> {
    return this.transaction([DATA], 'readonly', (tx) => settle(tx.objectStore(DATA).getAllKeys() as IDBRequest<string[]>));
  }

  async dataFiles(): Promise<DataFile[]> {
    const files = await this.transaction([DATA], 'readonly', (tx) => settle(tx.objectStore(DATA).getAll() as IDBRequest<DataFile[]>));
    return files.map(({ path, bytes }) => ({ path, bytes }));
  }

  async dataFile(path: string): Promise<Uint8Array | undefined> {
    const file = await this.transaction([DATA], 'readonly', (tx) => settle(tx.objectStore(DATA).get(path) as IDBRequest<DataFile | undefined>));
    return file?.bytes;
  }

  async commit({ puts = [], deletes = [], data = [] }: Batch): Promise<CommitResult> {
    const saved: ObjectKey[] = [];
    const deleted: ObjectKey[] = [];
    try {
      await this.transaction(data.length > 0 ? [OBJECTS, DATA] : [OBJECTS], 'readwrite', async (tx) => {
        const objects = tx.objectStore(OBJECTS);
        for (const { record, ifAbsent } of puts) {
          const key = { type: record.type, id: record.id };
          if (ifAbsent && (await there(objects, key))) {
            throw new CheckFailed({ check: 'absent', key });
          }
          objects.put(record);
          saved.push(key);
        }
        for (const { type, id, ifPresent } of deletes) {
          const key = { type, id };
          if (await there(objects, key)) {
            objects.delete([type, id]);
            deleted.push(key);
          } else if (ifPresent) {
            throw new CheckFailed({ check: 'present', key });
          }
        }
        const files = data.length > 0 ? tx.objectStore(DATA) : undefined;
        for (const { path, bytes } of data) {
          // A view would store its whole buffer
          files!.put({ path, bytes: bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice() });
        }
      });
    } catch (err) {
      if (err instanceof CheckFailed) {
        return { ok: false, failed: err.failed };
      }
      throw err;
    }
    const changes = [...saved.map((key) => ({ event: 'update' as const, ...key })), ...deleted.map((key) => ({ event: 'delete' as const, ...key }))];
    if (changes.length > 0) {
      const channel = this.changes();
      changes.forEach((change) => channel?.postMessage(change));
    }
    return { ok: true, saved, deleted };
  }

  watch(listener: (change: ObjectChange) => void): () => void {
    this.changes();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async status(): Promise<DriverStatus> {
    return { location: 'browser' };
  }

  close(): void {
    this.channel?.close();
    this.channel = undefined;
    this.listeners.clear();
    this.db?.then((db) => db.close(), () => {});
    this.db = undefined;
  }

  // Runs `body` in one transaction on `stores`, and resolves to its result once the transaction
  // commits. `body` must make each request from the last one's settling, so the transaction stays
  // active; if it throws, the transaction aborts. IndexedDB's own failures are storageFailure's, but
  // for a database a newer release upgraded, which is FAILED_PRECONDITION.
  private async transaction<T>(stores: string[], mode: IDBTransactionMode, body: (tx: IDBTransaction) => Promise<T>): Promise<T> {
    try {
      const tx = (await this.connection()).transaction(stores, mode);
      const done = committed(tx);
      let result: T;
      try {
        result = await body(tx);
      } catch (err) {
        done.catch(() => {});
        try {
          tx.abort();
        } catch {
          // already finished
        }
        throw err;
      }
      await done;
      return result;
    } catch (err) {
      if (err instanceof RpcError || err instanceof CheckFailed) {
        throw err;
      }
      if (err instanceof Error && err.name === 'VersionError') {
        throw new RpcError(Code.FAILED_PRECONDITION, 'Another tab upgraded the workspace to a newer release of the app: reload this tab to keep working');
      }
      throw storageFailure(err);
    }
  }

  private connection(): Promise<IDBDatabase> {
    if (this.db === undefined) {
      const opening = openDatabase(this.factory, this.name, this.migrations).then((db) => {
        // Another tab is upgrading the schema: let it, and open again on the next call
        db.onversionchange = () => {
          db.close();
          if (this.db === opening) {
            this.db = undefined;
          }
        };
        return db;
      });
      opening.catch(() => {
        if (this.db === opening) {
          this.db = undefined;
        }
      });
      this.db = opening;
    }
    return this.db;
  }

  // The channel to the other tabs, opened at the first commit that changes an object, or the first listener
  private changes(): BroadcastChannel | undefined {
    if (this.channel === undefined && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(changesChannel(this.name));
      this.channel.onmessage = (event: MessageEvent) => {
        if (isChange(event.data)) {
          this.listeners.forEach((listener) => listener(event.data));
        }
      };
    }
    return this.channel;
  }
}

// Whether an object has `key`
const there = async (objects: IDBObjectStore, { type, id }: ObjectKey): Promise<boolean> => (await settle(objects.getKey([type, id]))) !== undefined;

const isChange = (data: unknown): data is ObjectChange =>
  typeof data === 'object' && data !== null && ['update', 'delete'].includes((data as ObjectChange).event)
  && typeof (data as ObjectChange).type === 'string' && typeof (data as ObjectChange).id === 'string';
