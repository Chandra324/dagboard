// The storage driver contract, which every driver under ObjectStore must meet: records
// and data files read back exactly, under awkward ids and paths, listed in UTF-16 code units;
// batches written whole or not at all, with their checks; one winner when two instances create one
// id; other instances hearing each change once, after its commit; close(); and status().

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DataFile, DriverStatus, ObjectChange, ObjectRecord, StorageDriver } from '../../src/store/index.ts';

/** A driver on new, empty storage, and another on the same storage at each call, as another tab. */
export type OpenDriver = () => { driver: StorageDriver; another(): StorageDriver };

const DAGBOARD = 'mq.dagboard.Dagboard';
const SNAPSHOT = 'mq.dag.DagResults';

// Ids a folder or a URL would trip on: a space inside, a slash, a percent, a leading dot, and
// characters outside the BMP, whose surrogates sort before U+FF5A in UTF-16 code units
const AWKWARD = ['b', 'a b', 'x/y', '100%', '.hidden', '\u{1F600} face', 'ｚend', 'A', 'a'];

const record = (type: string, id: string, variant = ''): ObjectRecord => ({
  type,
  id,
  object: { '@type': type, dag: { nodes: { '1': { function: { functionId: `_private/${id}${variant}` } } } }, ratio: 1.5, on: false, none: null, empty: [] },
  metadata: {
    hash: 'R0VUIHRoZSBzYW1lIGJ5dGVz', bytes: '42', schemaVersion: '3', author: '', mtimeUtc: '2026-10-19T09:00:00.123Z', parentHash: '',
    searchMetadata: { singleValue: { description: `café \u{1F4C8} ${variant}` }, multiValue: { tags: { items: ['a', ''] } } },
  },
});

// A record with nothing in it, as a save with no object keeps
const bare = (type: string, id: string): ObjectRecord => ({
  type, id, object: null,
  metadata: { hash: '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=', bytes: '0', schemaVersion: '', author: '', mtimeUtc: '2026-10-19T09:00:00Z', parentHash: '', searchMetadata: null },
});

const file = (path: string, ...bytes: number[]): DataFile => ({ path, bytes: new Uint8Array(bytes) });

const contents = async (driver: StorageDriver) => ({
  dagboards: await driver.list(DAGBOARD),
  snapshots: await driver.list(SNAPSHOT),
  data: (await driver.dataFiles()).map(({ path, bytes }) => [path, [...bytes]]),
});

// Lets every change that was coming arrive
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

/** The contract over the drivers `open` gives, whose status is `status`. */
export function describeStorageDriver(name: string, open: OpenDriver, status: DriverStatus = { location: 'browser' }): void {
  describe(`the ${name} storage driver`, () => {
    let drivers: StorageDriver[] = [];
    afterEach(() => {
      drivers.forEach((driver) => driver.close());
      drivers = [];
    });

    // A driver on new storage, and `another` to open more on it, all closed after the test
    function storage() {
      const { driver, another } = open();
      drivers.push(driver);
      return {
        driver,
        another: () => {
          const tab = another();
          drivers.push(tab);
          return tab;
        },
      };
    }

    describe('reads', () => {
      it('give each record back as it was committed, under awkward ids, and list a type by id in UTF-16 code units', async () => {
        const { driver } = storage();
        const records = AWKWARD.map((id) => record(DAGBOARD, id));
        expect(await driver.commit({ puts: [...records, bare(SNAPSHOT, 'a b'), record(SNAPSHOT, 'x/y')].map((r) => ({ record: r })) })).toMatchObject({ ok: true });

        for (const r of records) {
          expect(await driver.get(DAGBOARD, r.id)).toStrictEqual(r);
        }
        expect(await driver.get(SNAPSHOT, 'a b')).toStrictEqual(bare(SNAPSHOT, 'a b'));
        const ids = (await driver.list(DAGBOARD)).map(({ id }) => id);
        expect(ids).toEqual([...AWKWARD].sort());
        expect(ids.indexOf('\u{1F600} face')).toBeLessThan(ids.indexOf('ｚend'));
        expect(await driver.list(DAGBOARD)).toStrictEqual([...records].sort((a, b) => (a.id < b.id ? -1 : 1)));
        expect((await driver.list(SNAPSHOT)).map(({ id }) => id)).toEqual(['a b', 'x/y']);
      });

      it('find nothing under a key no object has', async () => {
        const { driver } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'board') }] });
        expect(await driver.get(DAGBOARD, 'other')).toBeUndefined();
        expect(await driver.get(SNAPSHOT, 'board')).toBeUndefined();
        expect(await driver.get(DAGBOARD, 'board ')).toBeUndefined();
        expect(await driver.list('mq.settings.UserSettings')).toEqual([]);
        expect(await driver.dataPaths()).toEqual([]);
        expect(await driver.dataFiles()).toEqual([]);
        expect(await driver.dataFile('a.csv')).toBeUndefined();
      });

      it('give data files back byte for byte, a view as its own bytes, by path in UTF-16 code units', async () => {
        const { driver } = storage();
        const view = new Uint8Array([9, 0, 255, 7, 9]).subarray(1, 4);
        await driver.commit({ data: [file('b c.csv', 1, 2), { path: '%.bin', bytes: view }, file('.x/\u{1F600}.txt'), file('ｚ.bin', 3), file('a/b.parquet', 4)] });

        expect(await driver.dataPaths()).toEqual(['%.bin', '.x/\u{1F600}.txt', 'a/b.parquet', 'b c.csv', 'ｚ.bin']);
        const files = await driver.dataFiles();
        expect(files.map(({ path, bytes }) => [path, [...bytes]])).toEqual([
          ['%.bin', [0, 255, 7]], ['.x/\u{1F600}.txt', []], ['a/b.parquet', [4]], ['b c.csv', [1, 2]], ['ｚ.bin', [3]],
        ]);
        // Its own bytes, not the buffer the view was cut from
        expect(files.every(({ bytes }) => bytes.byteLength === bytes.buffer.byteLength)).toBe(true);
        // One by one
        expect([...(await driver.dataFile('%.bin'))!]).toEqual([0, 255, 7]);
        expect([...(await driver.dataFile('a/b.parquet'))!]).toEqual([4]);
        expect(await driver.dataFile('a')).toBeUndefined();
        expect(await driver.dataFile('B C.csv')).toBeUndefined();
      });

      it("keep what was committed when the caller's arrays and objects change after", async () => {
        const { driver } = storage();
        const r = record(DAGBOARD, 'board');
        const bytes = new Uint8Array([1, 2]);
        await driver.commit({ puts: [{ record: r }], data: [{ path: 'a.csv', bytes }] });
        (r.object as { ratio: number }).ratio = 2;
        bytes[0] = 7;
        (await driver.dataFiles())[0].bytes[1] = 7;
        (await driver.dataFile('a.csv'))![0] = 7;
        (await driver.get(DAGBOARD, 'board'))!.metadata.hash = 'changed';
        expect(await driver.get(DAGBOARD, 'board')).toStrictEqual(record(DAGBOARD, 'board'));
        expect([...(await driver.dataFiles())[0].bytes]).toEqual([1, 2]);
      });
    });

    describe('commits', () => {
      it('apply the puts, then the deletes, then the data files, and answer with what they saved and deleted', async () => {
        const { driver } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'old') }], data: [file('a.csv', 1)] });
        const result = await driver.commit({
          puts: [{ record: record(DAGBOARD, 'new') }, { record: record(DAGBOARD, 'brief') }, { record: record(DAGBOARD, 'old', ' again') }],
          deletes: [{ type: DAGBOARD, id: 'old' }, { type: DAGBOARD, id: 'never' }, { type: DAGBOARD, id: 'brief' }],
          data: [file('a.csv', 2), file('b.csv', 3)],
        });
        expect(result).toEqual({
          ok: true,
          saved: [{ type: DAGBOARD, id: 'new' }, { type: DAGBOARD, id: 'brief' }, { type: DAGBOARD, id: 'old' }],
          deleted: [{ type: DAGBOARD, id: 'old' }, { type: DAGBOARD, id: 'brief' }],
        });
        expect(await contents(driver)).toEqual({ dagboards: [record(DAGBOARD, 'new')], snapshots: [], data: [['a.csv', [2]], ['b.csv', [3]]] });
      });

      it('replace a record under the same key', async () => {
        const { driver } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'board') }] });
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'board', ' 2') }] });
        expect(await driver.list(DAGBOARD)).toStrictEqual([record(DAGBOARD, 'board', ' 2')]);
      });

      it('let a put that requires its object absent replace nothing, and write nothing else, data files included', async () => {
        const { driver } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'b') }, { record: record(SNAPSHOT, 'b') }] });
        const before = await contents(driver);
        const result = await driver.commit({
          puts: [{ record: record(DAGBOARD, 'a') }, { record: record(DAGBOARD, 'b', ' new'), ifAbsent: true }, { record: record(DAGBOARD, 'c') }],
          deletes: [{ type: SNAPSHOT, id: 'b' }],
          data: [file('a.csv', 1)],
        });
        expect(result).toEqual({ ok: false, failed: { check: 'absent', key: { type: DAGBOARD, id: 'b' } } });
        expect(await contents(driver)).toEqual(before);
        expect(await driver.commit({ puts: [{ record: record(DAGBOARD, 'c'), ifAbsent: true }] })).toMatchObject({ ok: true });
      });

      it('let a delete that requires its object there delete nothing, and write nothing else, data files included', async () => {
        const { driver } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'b') }, { record: record(SNAPSHOT, 'b') }] });
        const before = await contents(driver);
        const result = await driver.commit({
          puts: [{ record: record(DAGBOARD, 'a') }],
          deletes: [{ type: SNAPSHOT, id: 'b' }, { type: DAGBOARD, id: 'none', ifPresent: true }],
          data: [file('a.csv', 1)],
        });
        expect(result).toEqual({ ok: false, failed: { check: 'present', key: { type: DAGBOARD, id: 'none' } } });
        expect(await contents(driver)).toEqual(before);
        expect(await driver.commit({ deletes: [{ type: DAGBOARD, id: 'b', ifPresent: true }] }))
          .toEqual({ ok: true, saved: [], deleted: [{ type: DAGBOARD, id: 'b' }] });
      });

      it("check what the batch's earlier steps wrote", async () => {
        const { driver } = storage();
        expect(await driver.commit({ puts: [{ record: record(DAGBOARD, 'a') }], deletes: [{ type: DAGBOARD, id: 'a', ifPresent: true }] }))
          .toEqual({ ok: true, saved: [{ type: DAGBOARD, id: 'a' }], deleted: [{ type: DAGBOARD, id: 'a' }] });
        expect(await driver.commit({ puts: [{ record: record(DAGBOARD, 'b') }, { record: record(DAGBOARD, 'b', ' again'), ifAbsent: true }] }))
          .toEqual({ ok: false, failed: { check: 'absent', key: { type: DAGBOARD, id: 'b' } } });
        expect(await driver.list(DAGBOARD)).toEqual([]);
      });

      it("keep both of two instances' commits, made at once", async () => {
        const { driver, another } = storage();
        const tab = another();
        await Promise.all([
          driver.commit({ puts: [{ record: record(DAGBOARD, 'a') }, { record: record(DAGBOARD, 'b') }], data: [file('a.csv', 1)] }),
          tab.commit({ puts: [{ record: record(SNAPSHOT, 'a') }, { record: record(SNAPSHOT, 'b') }], data: [file('b.csv', 2)] }),
        ]);
        expect(await contents(another())).toEqual({
          dagboards: [record(DAGBOARD, 'a'), record(DAGBOARD, 'b')], snapshots: [record(SNAPSHOT, 'a'), record(SNAPSHOT, 'b')], data: [['a.csv', [1]], ['b.csv', [2]]],
        });
      });

      it('let exactly one of two instances create an id', async () => {
        const { driver, another } = storage();
        const tab = another();
        const results = await Promise.all([
          driver.commit({ puts: [{ record: record(DAGBOARD, 'board', ' mine'), ifAbsent: true }] }),
          tab.commit({ puts: [{ record: record(DAGBOARD, 'board', ' theirs'), ifAbsent: true }] }),
        ]);
        expect(results.filter(({ ok }) => ok)).toHaveLength(1);
        expect(results.find(({ ok }) => !ok)).toEqual({ ok: false, failed: { check: 'absent', key: { type: DAGBOARD, id: 'board' } } });
        const winner = results[0].ok ? ' mine' : ' theirs';
        expect(await another().get(DAGBOARD, 'board')).toStrictEqual(record(DAGBOARD, 'board', winner));
      });
    });

    describe('other instances on the same storage', () => {
      it('read what a commit wrote', async () => {
        const { driver, another } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'board') }], data: [file('a.csv', 1)] });
        expect(await contents(another())).toEqual(await contents(driver));
      });

      it('hear of each object a commit saves or deletes, once, after it has committed', async () => {
        const { driver, another } = storage();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'old') }] });
        const tab = another();
        const heard: ObjectChange[] = [];
        const read: Promise<ObjectRecord | undefined>[] = [];
        tab.watch((change) => {
          heard.push(change);
          read.push(tab.get(change.type, change.id));
        });
        await driver.commit({
          puts: [{ record: record(DAGBOARD, 'x') }, { record: record(SNAPSHOT, 'x') }],
          deletes: [{ type: DAGBOARD, id: 'old' }, { type: DAGBOARD, id: 'never' }],
          data: [file('a.csv', 1)],
        });
        await vi.waitFor(() => expect(heard).toHaveLength(3));
        await settled();
        expect(heard).toEqual([
          { event: 'update', type: DAGBOARD, id: 'x' },
          { event: 'update', type: SNAPSHOT, id: 'x' },
          { event: 'delete', type: DAGBOARD, id: 'old' },
        ]);
        // Each read made on hearing finds the commit
        expect(await Promise.all(read)).toStrictEqual([record(DAGBOARD, 'x'), record(SNAPSHOT, 'x'), undefined]);
      });

      it("don't hear of the commits made before they began to listen", async () => {
        const { driver, another } = storage();
        const tab = another();
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'before') }] });
        const heard: ObjectChange[] = [];
        tab.watch((change) => heard.push(change));
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'after') }] });
        await vi.waitFor(() => expect(heard).toHaveLength(1));
        await settled();
        expect(heard).toEqual([{ event: 'update', type: DAGBOARD, id: 'after' }]);
      });

      it("don't hear of an instance's own commits, a failed batch's, or a data file's", async () => {
        const { driver, another } = storage();
        const tab = another();
        const own: ObjectChange[] = [];
        const heard: ObjectChange[] = [];
        driver.watch((change) => own.push(change));
        tab.watch((change) => heard.push(change));
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'a') }] });
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'b') }, { record: record(DAGBOARD, 'a'), ifAbsent: true }] });
        await driver.commit({ deletes: [{ type: DAGBOARD, id: 'none', ifPresent: true }] });
        await driver.commit({ data: [file('a.csv', 1)] });
        await driver.commit({ deletes: [{ type: DAGBOARD, id: 'none' }] });
        await driver.commit({ puts: [{ record: record(DAGBOARD, 'last') }] });
        await vi.waitFor(() => expect(heard).toContainEqual({ event: 'update', type: DAGBOARD, id: 'last' }));
        await settled();
        expect(heard).toEqual([{ event: 'update', type: DAGBOARD, id: 'a' }, { event: 'update', type: DAGBOARD, id: 'last' }]);
        expect(own).toEqual([]);
      });

      it("stop hearing once they unsubscribe or close, and the storage keeps what's committed", async () => {
        const { driver, another } = storage();
        const unsubscribed = vi.fn();
        const closed = vi.fn();
        const heard: ObjectChange[] = [];
        another().watch(unsubscribed)();
        const tab = another();
        tab.watch(closed);
        tab.close();
        another().watch((change) => heard.push(change));

        await driver.commit({ puts: [{ record: record(DAGBOARD, 'board') }] });
        await vi.waitFor(() => expect(heard).toHaveLength(1));
        await settled();
        expect(unsubscribed).not.toHaveBeenCalled();
        expect(closed).not.toHaveBeenCalled();

        driver.close();
        expect(await another().get(DAGBOARD, 'board')).toStrictEqual(record(DAGBOARD, 'board'));
      });
    });

    it('says where the workspace is kept, before and after closing', async () => {
      const { driver } = storage();
      await expect(driver.status()).resolves.toEqual(status);
      driver.close();
      await expect(driver.status()).resolves.toEqual(status);
    });
  });
}
