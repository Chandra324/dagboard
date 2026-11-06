// A write the browser refuses for want of storage: IndexedDB aborts its transaction with a
// QuotaExceededError whose message is empty, and the object store and the device's store say so
// with STORAGE_FULL, and a message that says what frees space, instead of IndexedDB's own.

import 'fake-indexeddb/auto';
import { IDBDatabase as FakeDatabase, IDBFactory } from 'fake-indexeddb';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { BROWSER_STORAGE_ERROR_DOMAIN, STORAGE_FULL } from '@microquant/contracts/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_FULL_MESSAGE, storageFailure } from '../../src/store/database.ts';
import { DAGBOARD, IndexedDBDeviceStore, IndexedDBDriver, ObjectStore } from '../../src/store/index.ts';
import type { ObjectRecord } from '../../src/store/driver.ts';

const STORAGE_FULL_INFO = { '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: STORAGE_FULL, domain: BROWSER_STORAGE_ERROR_DOMAIN, metadata: {} };

const RECORD: ObjectRecord = {
  type: DAGBOARD, id: 'a', object: null,
  metadata: { hash: '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=', bytes: '0', schemaVersion: '', author: '', mtimeUtc: '2026-11-05T09:00:00Z', parentHash: '', searchMetadata: null },
};

const quotaExceeded = () => new DOMException('', 'QuotaExceededError');

afterEach(() => vi.restoreAllMocks());

/**
 * Has every database's read-write transactions end as the browser's do when the site's storage is
 * full: aborted, with `error` as the transaction's error, once its requests are done. The fake
 * keeps what they wrote, which these tests don't read back.
 */
function refuseWrites(error: () => unknown = quotaExceeded): void {
  const transaction = FakeDatabase.prototype.transaction;
  vi.spyOn(FakeDatabase.prototype, 'transaction').mockImplementation(function (this: IDBDatabase, ...args: Parameters<IDBDatabase['transaction']>) {
    const tx = transaction.apply(this, args);
    if (args[1] === 'readwrite') {
      // The fake completes the transaction only while it has no error, and then the store hears
      // its abort instead
      let refused: unknown = null;
      Object.defineProperties(tx, {
        oncomplete: { get: () => null, set: () => {}, configurable: true },
        error: { get: () => refused, configurable: true },
      });
      tx.addEventListener('complete', () => {
        refused = error();
        tx.onabort?.call(tx, new Event('abort'));
      });
    }
    return tx;
  });
}

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

describe('a write the browser has no storage for', () => {
  it("fails the object store's commit with STORAGE_FULL, and a message that says what frees space", async () => {
    const driver = new IndexedDBDriver({ indexedDB: new IDBFactory(), name: 'test' });
    await driver.list(DAGBOARD);
    refuseWrites();
    const err = await rejection(driver.commit({ puts: [{ record: RECORD }] }));
    expect(err.code).toBe(Code.RESOURCE_EXHAUSTED);
    expect(err.message).toBe(STORAGE_FULL_MESSAGE);
    expect(err.details).toEqual([STORAGE_FULL_INFO]);
    // Reads still answer
    await expect(driver.dataPaths()).resolves.toEqual([]);
    driver.close();
  });

  it('fails a save, as Save and the environment update make, with STORAGE_FULL', async () => {
    const store = new ObjectStore({ indexedDB: new IDBFactory(), name: 'test', author: 'me', persist: async () => true });
    await store.list(DAGBOARD);
    refuseWrites();
    const err = await rejection(store.save({ type: DAGBOARD, id: 'board', object: { '@type': DAGBOARD, dag: { nodes: {} } } }));
    expect(err.code).toBe(Code.RESOURCE_EXHAUSTED);
    expect(err.details).toEqual([STORAGE_FULL_INFO]);
    store.close();
  });

  it("fails the device's record of a sync with STORAGE_FULL", async () => {
    const device = new IndexedDBDeviceStore({ indexedDB: new IDBFactory() });
    await device.folder();
    refuseWrites();
    const err = await rejection(device.record([{ path: 'dagboards/a.dgb', hash: 'h', lastModified: 1, size: 2 }]));
    expect(err.code).toBe(Code.RESOURCE_EXHAUSTED);
    expect(err.message).toBe(STORAGE_FULL_MESSAGE);
    expect(err.details).toEqual([STORAGE_FULL_INFO]);
    device.close();
  });

  it('keeps any other failure of IndexedDB as INTERNAL, with its own message', async () => {
    const driver = new IndexedDBDriver({ indexedDB: new IDBFactory(), name: 'test' });
    await driver.list(DAGBOARD);
    refuseWrites(() => new DOMException('The disk broke', 'UnknownError'));
    const err = await rejection(driver.commit({ puts: [{ record: RECORD }] }));
    expect(err.code).toBe(Code.INTERNAL);
    expect(err.message).toBe('IndexedDB: The disk broke');
    expect(err.details).toEqual([]);
    driver.close();
  });

  it("counts a DOMException with the quota's legacy code, 22, under another name", () => {
    const legacy = Object.defineProperties(new DOMException('', 'Error'), { name: { value: 'QUOTA_EXCEEDED_ERR' }, code: { value: 22 } });
    expect(storageFailure(legacy).details).toEqual([STORAGE_FULL_INFO]);
    expect(storageFailure(new Error('no')).code).toBe(Code.INTERNAL);
  });
});
