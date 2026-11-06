// The object store: sos's SimpleObjectStore for one user, over a storage driver
// (driver.ts), IndexedDB's by default. The edition has one workspace, _root's
// _private bucket, so objects are keyed by their type and id alone. Each keeps sos's metadata with
// sos's hash, so the same saves get the same answers as on the multi-user stack.

import { toJson, type JsonObject, type JsonValue, type Registry } from '@bufbuild/protobuf';
import { base64Decode, base64Encode } from '@bufbuild/protobuf/wire';
import { timestampFromDate, TimestampSchema } from '@bufbuild/protobuf/wkt';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { sameBytes } from '../bytes.ts';
import { readAny, SHARED_TYPES } from './any.ts';
import type { Migration } from './database.ts';
import type { Batch, DataFile, DriverStatus, ObjectChange, ObjectKey, ObjectRecord, StorageDriver } from './driver.ts';
import { objectHash } from './hash.ts';
import { IndexedDBDriver } from './indexeddb.ts';
import { OverlayDriver } from './overlay.ts';
import type { ObjectMetadataJson, SearchMetadataJson } from './types.ts';

export type { DataFile, ObjectChange, ObjectKey, ObjectRecord } from './driver.ts';

/** A save, as ObjectSaveRequest (object_store.proto:107) asks for one. */
export interface SaveRequest {
  type: string;
  id: string;
  /** A google.protobuf.Any in the gateway's JSON. */
  object?: JsonValue;
  schemaVersion?: string;
  parentHash?: Uint8Array;
  searchMetadata?: SearchMetadataJson | null;
  /** Refuse to replace an object that exists, with ALREADY_EXISTS. */
  disallowOverwrite?: boolean;
}

/** What write() writes all at once. */
export interface WriteBatch {
  /** Objects to save, each as save() saves it. */
  save?: SaveRequest[];
  /** Objects to delete. One that isn't there is left alone. */
  delete?: ObjectKey[];
  /** Data files to keep, each replacing any at its path. */
  data?: DataFile[];
}

export interface ObjectStoreOptions {
  /** Where the workspace is kept. Default: IndexedDB's driver, with the three options below. */
  driver?: StorageDriver;
  /** Where the database lives, without a driver. Default: the global indexedDB. */
  indexedDB?: IDBFactory;
  /** The database's name, without a driver. Default: microquant. */
  name?: string;
  /** The schema's steps, without a driver. Default: MIGRATIONS. */
  migrations?: readonly Migration[];
  /** The message types objects can have. Default: the shared protos' messages. */
  registry?: Registry;
  /** Who saves objects, as the metadata's author. Default: no one, "". */
  author?: string;
  /** The clock for the metadata's mtime. */
  now?: () => Date;
  /**
   * Asks the browser to keep the data when storage runs low, after the first write. Default:
   * navigator.storage.persist, which only a window has, so in a worker the main thread asks.
   */
  persist?: () => Promise<boolean>;
}

export class ObjectStore {
  private readonly driver: StorageDriver;
  private readonly registry: Registry;
  private readonly author: string;
  private readonly now: () => Date;
  private readonly persist: () => Promise<boolean>;
  private persistRequested = false;
  private readonly committed = new Set<() => void>();

  constructor(options: ObjectStoreOptions = {}) {
    this.driver = options.driver ?? new IndexedDBDriver(options);
    this.registry = options.registry ?? SHARED_TYPES;
    this.author = options.author ?? '';
    this.now = options.now ?? (() => new Date());
    this.persist = options.persist ?? persistStorage;
  }

  /**
   * Saves an object, as sos's PutObject does, and answers with its metadata. The objects in
   * `alsoDelete` that are there are deleted in the same commit, or none are when the save fails.
   */
  async save(request: SaveRequest, alsoDelete: ObjectKey[] = []): Promise<ObjectMetadataJson> {
    const record = await this.prepare(request);
    await this.commit({ puts: [{ record, ifAbsent: request.disallowOverwrite }], deletes: alsoDelete });
    return record.metadata;
  }

  /**
   * Saves and deletes objects and keeps data files in one commit, so that all of them are written
   * or none are, as when a save that disallows overwrites finds its object there. Each object saved
   * or deleted is announced to the other tabs once it commits.
   */
  async write({ save = [], delete: deletes = [], data = [] }: WriteBatch): Promise<void> {
    const records = await Promise.all(save.map((request) => this.prepare(request)));
    await this.commit({ puts: records.map((record, i) => ({ record, ifAbsent: save[i].disallowOverwrite })), deletes, data });
  }

  /** The data files, by path. */
  dataFiles(): Promise<DataFile[]> {
    return this.driver.dataFiles();
  }

  /** The data files' paths, in order. */
  dataPaths(): Promise<string[]> {
    return this.driver.dataPaths();
  }

  /** A data file's bytes, or undefined when there's none at `path`. */
  dataFile(path: string): Promise<Uint8Array | undefined> {
    return this.driver.dataFile(path);
  }

  /**
   * An object and its metadata, as sos's GetObject answers. When `previousHash` is the
   * object's hash, the caller already has it, so the object is left out.
   */
  async get(type: string, id: string, previousHash?: Uint8Array): Promise<{ metadata: ObjectMetadataJson; object: JsonObject | null }> {
    const { metadata, object } = await this.record(type, id);
    const unchanged = previousHash !== undefined && previousHash.length > 0 && sameBytes(previousHash, base64Decode(metadata.hash));
    return { metadata, object: unchanged ? null : object };
  }

  /** An object's metadata, as sos's GetMetadata answers. */
  async metadata(type: string, id: string): Promise<ObjectMetadataJson> {
    return (await this.record(type, id)).metadata;
  }

  /** The objects of a type, by id, as sos's ListObjects filters them: by a regex on the id. */
  async list(type: string, regexPattern = ''): Promise<ObjectRecord[]> {
    let regex: RegExp | undefined;
    try {
      regex = regexPattern === '' ? undefined : new RegExp(regexPattern);
    } catch {
      throw new RpcError(Code.INVALID_ARGUMENT, 'Invalid regex query');
    }
    const records = await this.driver.list(type);
    return records.filter(({ id }) => regex === undefined || regex.test(id));
  }

  /**
   * Deletes an object, as sos's DeleteObject does in production: one that isn't there is
   * NOT_FOUND. The objects in `alsoDelete` that are there are deleted in the same commit, or none
   * are when the object isn't there.
   */
  async delete(type: string, id: string, alsoDelete: ObjectKey[] = []): Promise<void> {
    await this.commit({ deletes: [{ type, id, ifPresent: true }, ...alsoDelete] });
  }

  /** Where the workspace is kept, as the driver says. It never rejects. */
  status(): Promise<DriverStatus> {
    return this.driver.status();
  }

  /** Calls `listener` after each write another tab's store makes. Returns the unsubscribe. */
  onChange(listener: (change: ObjectChange) => void): () => void {
    return this.driver.watch(listener);
  }

  /** Calls `listener` after each of this store's own commits that saves or deletes an object, such as a workspace's first save. Returns the unsubscribe. */
  onCommit(listener: () => void): () => void {
    this.committed.add(listener);
    return () => this.committed.delete(listener);
  }

  close(): void {
    this.driver.close();
  }

  /**
   * A store over a draft of this one's workspace: it reads the workspace and keeps its
   * own writes in memory, on an OverlayDriver, so the workspace never changes, and it never asks
   * the browser to keep its data. Closing it drops the draft, and leaves this store open.
   */
  draft(): ObjectStore {
    return new ObjectStore({
      driver: new OverlayDriver(this.driver), registry: this.registry, author: this.author, now: this.now, persist: async () => false,
    });
  }

  private prepare(request: SaveRequest): Promise<ObjectRecord> {
    return prepareRecord(request, { registry: this.registry, author: this.author, now: this.now() });
  }

  private async record(type: string, id: string): Promise<ObjectRecord> {
    const record = await this.driver.get(type, id);
    if (record === undefined) {
      throw new RpcError(Code.NOT_FOUND, `No id \`${id}\``);
    }
    return record;
  }

  // Commits `batch`, with sos's answer to a failed check, and asks for persistence once it has written
  private async commit(batch: Batch): Promise<void> {
    const result = await this.driver.commit(batch);
    if (!result.ok) {
      const { check, key } = result.failed;
      throw check === 'absent'
        ? new RpcError(Code.ALREADY_EXISTS, `Object with id \`${key.id}\` already exists`)
        : new RpcError(Code.NOT_FOUND, `No objectId '${key.id}'`);
    }
    if (result.saved.length + result.deleted.length + (batch.data?.length ?? 0) > 0) {
      this.requestPersistence();
    }
    if (result.saved.length + result.deleted.length > 0) {
      this.committed.forEach((listener) => listener());
    }
  }

  private requestPersistence(): void {
    if (!this.persistRequested) {
      this.persistRequested = true;
      this.persist().catch(() => false);
    }
  }
}

/**
 * The record a save writes, with sos's metadata: the hash and size of the object as the registry
 * packs it, `author` and the time `now`. A folder's sync gives the records it brings in the same.
 * Throws INVALID_ARGUMENT, as sos does, for an empty id or an object it can't read.
 */
export async function prepareRecord(request: SaveRequest, { registry, author, now }: { registry: Registry; author: string; now: Date }): Promise<ObjectRecord> {
  const { type } = request;
  const id = objectId(request.id);
  if (id === '') {
    throw new RpcError(Code.INVALID_ARGUMENT, 'Empty Object ID');
  }
  const packed = request.object === undefined ? undefined : readAny(request.object, registry);
  const value = packed?.value ?? new Uint8Array();
  const metadata: ObjectMetadataJson = {
    hash: base64Encode(await objectHash(packed?.typeUrl ?? '', value)),
    bytes: String(value.length),
    schemaVersion: request.schemaVersion ?? '',
    author,
    mtimeUtc: toJson(TimestampSchema, timestampFromDate(now)) as string,
    parentHash: base64Encode(request.parentHash ?? new Uint8Array()),
    searchMetadata: request.searchMetadata ?? null,
  };
  return { type, id, object: packed?.json ?? null, metadata };
}

/** The id a save stores an object under: sos trims spaces only. */
export const objectId = (id: string): string => id.replace(/^ +| +$/g, '');

// StorageManager.persist is only exposed to windows, so TypeScript's worker types lack it
async function persistStorage(): Promise<boolean> {
  const storage = globalThis.navigator?.storage as (StorageManager & { persist?: () => Promise<boolean> }) | undefined;
  if (storage?.persist === undefined) {
    return false;
  }
  return (await storage.persisted()) || storage.persist();
}
