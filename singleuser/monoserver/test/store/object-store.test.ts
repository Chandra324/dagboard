// The object store over each storage driver (drivers.ts): sos's semantics, writes in one commit,
// data files, two tabs on one storage and persistence; and against an in-memory IndexedDB, with no
// driver given, its schema migrations.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { base64Decode } from '@bufbuild/protobuf/wire';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DATA, MIGRATIONS, OBJECTS, ObjectStore, SCHEMA_VERSION, StorageService, type Migration, type ObjectChange, type ObjectStoreOptions,
} from '../../src/store/index.ts';
import { DRIVERS } from './drivers.ts';
import { widgetKey } from '../../src/widgets/installed.ts';
import { PACKAGE_SOURCES } from '../../src/widgets/sources.ts';

const DAGBOARD = 'mq.dagboard.Dagboard';
const SNAPSHOT = 'mq.dag.DagResults';
const NOW = new Date('2026-10-18T09:00:00.123Z');

const dagboard = (functionId: string) => ({
  '@type': DAGBOARD,
  dag: { nodes: { '1': { function: { functionId } } } },
});

const snapshot = () => ({ '@type': SNAPSHOT, results: [{ id: 1, results: { items: [] } }] });

const stores: ObjectStore[] = [];
afterEach(() => stores.splice(0).forEach((store) => store.close()));

// A store over IndexedDB's driver, from the options, unless they give another
function openStore(options: ObjectStoreOptions = {}): ObjectStore {
  const store = new ObjectStore({ indexedDB: new IDBFactory(), name: 'test', author: 'me', now: () => NOW, persist: async () => true, ...options });
  stores.push(store);
  return store;
}

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

describe.each(DRIVERS)('over the $name driver', ({ storage }) => {
  // A store on new storage, or on `tab`'s, as another tab
  const open = (options: ObjectStoreOptions = {}, tab = storage()) => openStore({ driver: tab(), ...options });

  describe('ObjectStore', () => {
    it('saves an object with the metadata sos gives it', async () => {
      const store = open();
      const metadata = await store.save({
        type: DAGBOARD, id: 'board', object: dagboard('_private/f'), schemaVersion: '3', parentHash: new Uint8Array([1, 2]),
        searchMetadata: { singleValue: { icon: 'x' }, multiValue: { tags: { items: ['a'] } } },
      });
      expect(metadata).toEqual({
        hash: expect.stringMatching(/^[A-Za-z0-9+/]{43}=$/),
        bytes: expect.stringMatching(/^[1-9][0-9]*$/),
        schemaVersion: '3',
        author: 'me',
        mtimeUtc: '2026-10-18T09:00:00.123Z',
        parentHash: 'AQI=',
        searchMetadata: { singleValue: { icon: 'x' }, multiValue: { tags: { items: ['a'] } } },
      });
      const { metadata: got, object } = await store.get(DAGBOARD, 'board');
      expect(got).toEqual(metadata);
      // In the gateway's JSON, with unpopulated fields
      expect(object).toMatchObject({ '@type': DAGBOARD, dag: { nodes: { '1': { function: { functionId: '_private/f', timeoutMilliseconds: 0 } } } } });
      expect(await store.metadata(DAGBOARD, 'board')).toEqual(metadata);
    });

    it('gives the same object the same hash, and another object another', async () => {
      const store = open();
      const a = await store.save({ type: DAGBOARD, id: 'a', object: dagboard('_private/f') });
      const b = await store.save({ type: DAGBOARD, id: 'b', object: dagboard('_private/f') });
      const c = await store.save({ type: DAGBOARD, id: 'c', object: dagboard('_private/g') });
      expect(a.hash).toBe(b.hash);
      expect(c.hash).not.toBe(a.hash);
    });

    it('trims spaces from the id, and refuses an empty one', async () => {
      const store = open();
      await store.save({ type: DAGBOARD, id: '  board ', object: dagboard('f') });
      expect((await store.list(DAGBOARD)).map(({ id }) => id)).toEqual(['board']);
      const err = await rejection(store.save({ type: DAGBOARD, id: '  ', object: dagboard('f') }));
      expect(err).toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'Empty Object ID' });
    });

    it('refuses an object of a type it has no message for, or one it can\'t read', async () => {
      const store = open();
      expect((await rejection(store.save({ type: 'mq.settings.OrgSettings', id: 's', object: { '@type': 'mq.settings.OrgSettings' } }))).code)
        .toBe(Code.INVALID_ARGUMENT);
      expect((await rejection(store.save({ type: DAGBOARD, id: 'd', object: { '@type': DAGBOARD, dag: 'no' } }))).code).toBe(Code.INVALID_ARGUMENT);
      expect(await store.list(DAGBOARD)).toEqual([]);
    });

    it('replaces an object, unless the save disallows it', async () => {
      const store = open();
      const first = await store.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      const err = await rejection(store.save({ type: DAGBOARD, id: 'board', object: dagboard('g'), disallowOverwrite: true }));
      expect(err).toMatchObject({ code: Code.ALREADY_EXISTS, message: 'Object with id `board` already exists' });
      expect((await store.metadata(DAGBOARD, 'board')).hash).toBe(first.hash);
      const second = await store.save({ type: DAGBOARD, id: 'board', object: dagboard('g') });
      expect((await store.metadata(DAGBOARD, 'board')).hash).toBe(second.hash);
      expect(second.hash).not.toBe(first.hash);
    });

    it('leaves the object out of a get whose previous hash is the object\'s', async () => {
      const store = open();
      const { hash } = await store.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      expect((await store.get(DAGBOARD, 'board', base64Decode(hash))).object).toBeNull();
      expect((await store.get(DAGBOARD, 'board', new Uint8Array([1]))).object).not.toBeNull();
      expect((await store.get(DAGBOARD, 'board', new Uint8Array())).object).not.toBeNull();
    });

    it('answers NOT_FOUND for an object that isn\'t there, as sos does', async () => {
      const store = open();
      expect(await rejection(store.get(DAGBOARD, 'x'))).toMatchObject({ code: Code.NOT_FOUND, message: 'No id `x`' });
      expect((await rejection(store.metadata(DAGBOARD, 'x'))).code).toBe(Code.NOT_FOUND);
      expect(await rejection(store.delete(DAGBOARD, 'x'))).toMatchObject({ code: Code.NOT_FOUND, message: "No objectId 'x'" });
    });

    it('lists the objects of one type by id, filtered by a regex on the id', async () => {
      const store = open();
      for (const id of ['b', 'a2', 'a1']) {
        await store.save({ type: DAGBOARD, id, object: dagboard(id) });
      }
      await store.save({ type: 'mq.settings.UserSettings', id: 'a3', object: { '@type': 'mq.settings.UserSettings' } });
      expect((await store.list(DAGBOARD)).map(({ id }) => id)).toEqual(['a1', 'a2', 'b']);
      expect((await store.list(DAGBOARD, 'a')).map(({ id }) => id)).toEqual(['a1', 'a2']);
      expect((await store.list(DAGBOARD, '^b$')).map(({ id }) => id)).toEqual(['b']);
      expect(await rejection(store.list(DAGBOARD, '('))).toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'Invalid regex query' });
    });

    it('deletes an object', async () => {
      const store = open();
      await store.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      await store.delete(DAGBOARD, 'board');
      expect(await store.list(DAGBOARD)).toEqual([]);
    });

    it('deletes the objects a save or a delete names with it, those that are there', async () => {
      const store = open();
      await store.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      await store.save({ type: SNAPSHOT, id: 'board', object: snapshot() });
      await store.save({ type: DAGBOARD, id: 'board', object: dagboard('g') }, [{ type: SNAPSHOT, id: 'board' }, { type: SNAPSHOT, id: 'never' }]);
      expect(await store.list(SNAPSHOT)).toEqual([]);
      expect((await store.get(DAGBOARD, 'board')).object).toMatchObject(dagboard('g'));

      await store.save({ type: SNAPSHOT, id: 'board', object: snapshot() });
      await store.delete(DAGBOARD, 'board', [{ type: SNAPSHOT, id: 'board' }]);
      expect(await store.list(DAGBOARD)).toEqual([]);
      expect(await store.list(SNAPSHOT)).toEqual([]);
    });

    it('deletes nothing with a save that fails, or with a delete whose object isn\'t there', async () => {
      const store = open();
      await store.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      await store.save({ type: SNAPSHOT, id: 'board', object: snapshot() });
      const also = [{ type: SNAPSHOT, id: 'board' }];
      const overwrite = store.save({ type: DAGBOARD, id: 'board', object: dagboard('g'), disallowOverwrite: true }, also);
      expect((await rejection(overwrite)).code).toBe(Code.ALREADY_EXISTS);
      expect((await rejection(store.delete(DAGBOARD, 'none', also))).code).toBe(Code.NOT_FOUND);
      expect((await store.list(SNAPSHOT)).map(({ id }) => id)).toEqual(['board']);
    });

    it('keeps a save that has no object, as sos does', async () => {
      const store = open();
      const metadata = await store.save({ type: DAGBOARD, id: 'empty' });
      // SHA-256 of nothing
      expect(metadata).toMatchObject({ hash: '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=', bytes: '0' });
      expect((await store.get(DAGBOARD, 'empty')).object).toBeNull();
    });
  });

  describe('writes in one commit', () => {
    it('save and delete objects, and keep data files', async () => {
      const store = open();
      await store.save({ type: DAGBOARD, id: 'old', object: dagboard('f') });
      await store.write({
        save: [{ type: DAGBOARD, id: 'a', object: dagboard('a'), searchMetadata: { singleValue: { icon: 'x' }, multiValue: {} } }, { type: DAGBOARD, id: 'b' }],
        delete: [{ type: DAGBOARD, id: 'old' }, { type: DAGBOARD, id: 'never' }],
        data: [{ path: 'b.csv', bytes: new Uint8Array([2]) }, { path: 'a/x.parquet', bytes: new Uint8Array([1, 2, 3]).subarray(1) }],
      });
      expect((await store.list(DAGBOARD)).map(({ id }) => id)).toEqual(['a', 'b']);
      expect((await store.metadata(DAGBOARD, 'a')).searchMetadata).toEqual({ singleValue: { icon: 'x' }, multiValue: {} });
      expect(await store.dataPaths()).toEqual(['a/x.parquet', 'b.csv']);
      const files = await store.dataFiles();
      expect(files.map(({ path, bytes }) => [path, [...bytes]])).toEqual([['a/x.parquet', [2, 3]], ['b.csv', [2]]]);
      // A view is kept as its own bytes, not its whole buffer
      expect(files[0].bytes.buffer.byteLength).toBe(2);
    });

    it('write nothing when one save disallows an overwrite and finds its object', async () => {
      const store = open();
      await store.save({ type: DAGBOARD, id: 'b', object: dagboard('f') });
      const err = await rejection(store.write({
        save: [{ type: DAGBOARD, id: 'a', object: dagboard('a') }, { type: DAGBOARD, id: 'b', object: dagboard('b'), disallowOverwrite: true }],
        delete: [{ type: DAGBOARD, id: 'b' }],
        data: [{ path: 'a.csv', bytes: new Uint8Array([1]) }],
      }));
      expect(err.code).toBe(Code.ALREADY_EXISTS);
      expect((await store.list(DAGBOARD)).map(({ id }) => id)).toEqual(['b']);
      expect(await store.dataPaths()).toEqual([]);
    });

    it('write nothing when one object can\'t be read', async () => {
      const store = open();
      const err = await rejection(store.write({ save: [{ type: DAGBOARD, id: 'a', object: dagboard('a') }, { type: DAGBOARD, id: 'b', object: { '@type': 'mq.Nope' } }] }));
      expect(err.code).toBe(Code.INVALID_ARGUMENT);
      expect(await store.list(DAGBOARD)).toEqual([]);
    });
  });

  describe('two tabs on one storage', () => {
    it('see each other\'s writes, and hear of them', async () => {
      const tab = storage();
      const a = open({}, tab);
      const b = open({}, tab);
      const heardByA: ObjectChange[] = [];
      a.onChange((change) => heardByA.push(change));
      const heardByB = new Promise<ObjectChange[]>((resolve) => {
        const changes: ObjectChange[] = [];
        b.onChange((change) => {
          changes.push(change);
          if (changes.length === 2) {
            resolve(changes);
          }
        });
      });

      await a.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      expect((await b.get(DAGBOARD, 'board')).object).toMatchObject({ '@type': DAGBOARD });
      await a.delete(DAGBOARD, 'board');
      expect(await heardByB).toEqual([
        { event: 'update', type: DAGBOARD, id: 'board' },
        { event: 'delete', type: DAGBOARD, id: 'board' },
      ]);
      expect(await b.list(DAGBOARD)).toEqual([]);
      // A tab doesn't hear its own writes
      expect(heardByA).toEqual([]);
    });

    it("tell the other tab's window which dagboards and bricks a tab saves", async () => {
      const tab = storage();
      const a = open({}, tab);
      const b = open({}, tab);
      const listening = new AbortController();
      const changes = new StorageService(b).changes(listening.signal);
      expect((await changes.next()).value).toEqual({ bricks: [], dagboards: [], listening: true });
      const next = changes.next();
      await a.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      expect((await next).value).toEqual({ bricks: [], dagboards: ['_private/board'] });
      const last = changes.next();
      listening.abort();
      expect(await last).toEqual({ done: true, value: undefined });
    });

    it("tell the other tab's window when a tab installs or removes a widget package, or changes their sources", async () => {
      const tab = storage();
      const a = open({}, tab);
      const b = open({}, tab);
      const listening = new AbortController();
      const changes = new StorageService(b).changes(listening.signal);
      expect((await changes.next()).value).toEqual({ bricks: [], dagboards: [], listening: true });
      const struct = { '@type': 'google.protobuf.Struct', value: {} };
      // Another Struct, such as the sources' records, is no widget's
      await a.save({ type: 'google.protobuf.Struct', id: 'workspace.sources', object: struct });
      const package_ = widgetKey('acme-gauge');
      let next = changes.next();
      await a.save({ type: package_.type, id: package_.id, object: struct });
      expect((await next).value).toEqual({ bricks: [], dagboards: [], widgets: true });
      next = changes.next();
      await a.save({ type: PACKAGE_SOURCES.type, id: PACKAGE_SOURCES.id, object: struct });
      expect((await next).value).toEqual({ bricks: [], dagboards: [], widgets: true });
      next = changes.next();
      await a.delete(package_.type, package_.id);
      expect((await next).value).toEqual({ bricks: [], dagboards: [], widgets: true });
      listening.abort();
    });

    it('hear of each object a write saves or deletes, once it commits', async () => {
      const tab = storage();
      const a = open({}, tab);
      const b = open({}, tab);
      await a.save({ type: DAGBOARD, id: 'old', object: dagboard('f') });
      const heard: ObjectChange[] = [];
      b.onChange((change) => heard.push(change));
      await a.write({
        save: [{ type: DAGBOARD, id: 'new', object: dagboard('f') }],
        delete: [{ type: DAGBOARD, id: 'old' }, { type: DAGBOARD, id: 'never' }],
        data: [{ path: 'a.csv', bytes: new Uint8Array([1]) }],
      });
      await vi.waitFor(() => expect(heard).toHaveLength(2));
      expect(heard).toEqual([{ event: 'update', type: DAGBOARD, id: 'new' }, { event: 'delete', type: DAGBOARD, id: 'old' }]);
    });

    it('hear of the objects a save or a delete deletes with it', async () => {
      const tab = storage();
      const a = open({}, tab);
      const b = open({}, tab);
      await a.save({ type: SNAPSHOT, id: 'board', object: snapshot() });
      const heard: ObjectChange[] = [];
      b.onChange((change) => heard.push(change));
      await a.save({ type: DAGBOARD, id: 'board', object: dagboard('f') }, [{ type: SNAPSHOT, id: 'board' }]);
      await a.save({ type: SNAPSHOT, id: 'board', object: snapshot() });
      await a.delete(DAGBOARD, 'board', [{ type: SNAPSHOT, id: 'board' }, { type: SNAPSHOT, id: 'never' }]);
      await vi.waitFor(() => expect(heard).toHaveLength(5));
      expect(heard).toEqual([
        { event: 'update', type: DAGBOARD, id: 'board' },
        { event: 'delete', type: SNAPSHOT, id: 'board' },
        { event: 'update', type: SNAPSHOT, id: 'board' },
        { event: 'delete', type: DAGBOARD, id: 'board' },
        { event: 'delete', type: SNAPSHOT, id: 'board' },
      ]);
    });

    it('don\'t hear another storage\'s writes', async () => {
      const a = open();
      const b = open();
      const heard = vi.fn();
      b.onChange(heard);
      await a.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(heard).not.toHaveBeenCalled();
    });
  });

  describe('persistence', () => {
    it('is asked for once, after the first write', async () => {
      const persist = vi.fn(async () => true);
      const store = open({ persist });
      await store.list(DAGBOARD);
      await rejection(store.get(DAGBOARD, 'x'));
      expect(persist).not.toHaveBeenCalled();
      await store.save({ type: DAGBOARD, id: 'a', object: dagboard('f') });
      await store.save({ type: DAGBOARD, id: 'b', object: dagboard('f') });
      await store.delete(DAGBOARD, 'a');
      expect(persist).toHaveBeenCalledOnce();
    });

    it('doesn\'t fail a write when the browser refuses', async () => {
      const store = open({ persist: async () => Promise.reject(new Error('no')) });
      await store.save({ type: DAGBOARD, id: 'a', object: dagboard('f') });
      expect(await store.list(DAGBOARD)).toHaveLength(1);
    });
  });
});

describe("IndexedDB's driver", () => {
  it('doesn\'t hear another database\'s writes', async () => {
    const indexedDB = new IDBFactory();
    const a = openStore({ indexedDB, name: 'one' });
    const b = openStore({ indexedDB, name: 'two' });
    const heard = vi.fn();
    b.onChange(heard);
    await a.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('schema versions', () => {
  // A sample next version: an index of the objects by hash, and the records rewritten
  const next: Migration = (_db, tx) => {
    const objects = tx.objectStore(OBJECTS);
    objects.createIndex('byHash', 'metadata.hash');
    objects.openCursor().onsuccess = function () {
      const cursor = this.result;
      if (cursor) {
        cursor.update({ ...cursor.value, metadata: { ...cursor.value.metadata, schemaVersion: 'migrated' } });
        cursor.continue();
      }
    };
  };

  it('start at version 2, with the objects keyed by type and id, and the data files by path', async () => {
    const indexedDB = new IDBFactory();
    await openStore({ indexedDB }).list(DAGBOARD);
    expect(SCHEMA_VERSION).toBe(2);
    const db = await rawOpen(indexedDB, 'test');
    expect(db.version).toBe(SCHEMA_VERSION);
    expect(db.transaction(OBJECTS).objectStore(OBJECTS).keyPath).toEqual(['type', 'id']);
    expect(db.transaction(DATA).objectStore(DATA).keyPath).toBe('path');
    db.close();
  });

  it('bring a version 1 workspace up to version 2, keeping its objects', async () => {
    const indexedDB = new IDBFactory();
    const v1 = openStore({ indexedDB, migrations: MIGRATIONS.slice(0, 1) });
    const { hash } = await v1.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
    v1.close();
    const store = openStore({ indexedDB });
    expect((await store.metadata(DAGBOARD, 'board')).hash).toBe(hash);
    expect(await store.dataPaths()).toEqual([]);
  });

  it('upgrade a store written at the previous version', async () => {
    const indexedDB = new IDBFactory();
    const old = openStore({ indexedDB });
    const { hash } = await old.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
    old.close();

    const store = openStore({ indexedDB, migrations: [...MIGRATIONS, next] });
    const { metadata, object } = await store.get(DAGBOARD, 'board');
    expect(metadata).toMatchObject({ hash, schemaVersion: 'migrated' });
    expect(object).toMatchObject({ '@type': DAGBOARD });

    const db = await rawOpen(indexedDB, 'test');
    expect(db.version).toBe(MIGRATIONS.length + 1);
    const found = await new Promise((resolve) => {
      db.transaction(OBJECTS).objectStore(OBJECTS).index('byHash').get(hash).onsuccess = function () {
        resolve(this.result);
      };
    });
    expect(found).toMatchObject({ type: DAGBOARD, id: 'board' });
    db.close();
  });

  it('let a newer tab upgrade while an older one has the database open', async () => {
    const indexedDB = new IDBFactory();
    const older = openStore({ indexedDB });
    await older.save({ type: DAGBOARD, id: 'board', object: dagboard('f') });
    const newer = openStore({ indexedDB, migrations: [...MIGRATIONS, next] });
    expect((await newer.metadata(DAGBOARD, 'board')).schemaVersion).toBe('migrated');
    // The older tab's code can't read the newer schema
    expect((await rejection(older.list(DAGBOARD))).code).toBe(Code.FAILED_PRECONDITION);
  });

  it('refuse a database a newer release has upgraded', async () => {
    const indexedDB = new IDBFactory();
    await openStore({ indexedDB, migrations: [...MIGRATIONS, next] }).list(DAGBOARD);
    const err = await rejection(openStore({ indexedDB }).list(DAGBOARD));
    expect(err.code).toBe(Code.FAILED_PRECONDITION);
    expect(err.message).toMatch(/another tab upgraded the workspace/i);
  });
});

// Opens the database at whatever version it has
function rawOpen(indexedDB: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
