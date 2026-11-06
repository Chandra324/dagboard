// When a folder's driver syncs: a second after the last commit, when the tab is shown
// again, every 30 seconds while it's shown, or on the folder's changes where the browser reports
// them; one sync after another, failures to onError, and nothing once closed. And what the device
// keeps, in its own database beside the workspace's.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEVICE_DATABASE, FolderDriver, IndexedDBDeviceStore, SYNC_AFTER_COMMIT, SYNC_EVERY, type FolderChoice, type FolderHandle, type SyncedFile,
} from '../../src/store/index.ts';
import { DAGBOARD, dagboardUsing, searchMetadata } from '../bundles/fixtures.ts';
import { Clock } from './folder-fakes.ts';
import { device, tab, type Device, type Tab } from './folder-fixtures.ts';
import { MemoryFolder } from './memory-folder.ts';

let clock: Clock;
beforeEach(() => {
  clock = new Clock();
});

// The syncs the driver starts, which a test can wait for: `done` once the driver has none running
function syncs(driver: FolderDriver): { count: () => number; done: () => Promise<void> } {
  const runs: Promise<unknown>[] = [];
  const sync = driver.sync.bind(driver);
  vi.spyOn(driver, 'sync').mockImplementation(() => {
    const run = sync();
    runs.push(run);
    return run;
  });
  const done = async (): Promise<void> => {
    const started = runs.length;
    await Promise.allSettled(runs);
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (runs.length > started) {
      await done();
    }
  };
  return { count: () => runs.length, done };
}

// A tab syncing with a folder, once its first sync, scheduled as it opened, has run
async function opened(on: Device = device(), options: Parameters<typeof tab>[2] = {}): Promise<Tab & { folder: MemoryFolder; runs: ReturnType<typeof syncs> }> {
  const t = tab(on, clock, options);
  const folder = new MemoryFolder({ clock: clock.ms });
  await t.driver.use(folder);
  const runs = syncs(t.driver);
  t.timers.advance(0);
  await runs.done();
  expect(runs.count()).toBe(1);
  return { ...t, folder, runs };
}

const save = (t: Tab, name: string) =>
  t.store.save({ type: DAGBOARD, id: 'D1', object: { ...dagboardUsing(), tabs: [{ name }] }, searchMetadata: searchMetadata('first') });

describe("a folder's driver", () => {
  it('syncs a second after the last commit, once', async () => {
    const t = await opened();
    await save(t, 'One');
    t.timers.advance(SYNC_AFTER_COMMIT / 2);
    await save(t, 'Two');
    t.timers.advance(SYNC_AFTER_COMMIT - 1);
    expect(t.runs.count()).toBe(1);

    t.timers.advance(1);
    await t.runs.done();
    expect(t.runs.count()).toBe(2);
    expect((t.folder.json('dagboards/D1.dgb') as { dagboard: { tabs: unknown } }).dagboard.tabs).toEqual([{ name: 'Two' }]);
  });

  it("syncs every 30 seconds while the tab is shown, not while it's hidden, and at once when it's shown again", async () => {
    const t = await opened();
    t.timers.advance(SYNC_EVERY);
    await t.runs.done();
    expect(t.runs.count()).toBe(2);

    t.driver.visible(false);
    t.timers.advance(3 * SYNC_EVERY);
    expect(t.runs.count()).toBe(2);
    expect(t.timers.pending).toBe(0);

    t.driver.visible(true);
    t.timers.advance(0);
    await t.runs.done();
    expect(t.runs.count()).toBe(3);
    t.timers.advance(SYNC_EVERY);
    await t.runs.done();
    expect(t.runs.count()).toBe(4);
  });

  it("syncs on the folder's changes where the browser reports them, in place of every 30 seconds, until it goes back to the browser", async () => {
    let changed: (() => void) | undefined;
    const stop = vi.fn();
    const t = await opened(device(), {
      observe: async (folder, report) => {
        expect(folder.name).toBe('workspace');
        changed = report;
        return stop;
      },
    });
    t.timers.advance(3 * SYNC_EVERY);
    expect(t.runs.count()).toBe(1);

    changed!();
    changed!();
    t.timers.advance(SYNC_AFTER_COMMIT);
    expect(t.runs.count()).toBe(2);
    await t.runs.done();

    await t.driver.useBrowser();
    expect(stop).toHaveBeenCalledOnce();
    t.timers.advance(SYNC_EVERY);
    expect(t.runs.count()).toBe(3);
    await t.runs.done();
  });

  it('runs a sync asked for while one runs once after it, however many times it was asked', async () => {
    const on = device();
    // The next sync waits for the gate, once it holds the lock
    let gate: Promise<void> | undefined;
    const t = await opened(on, {
      exclusive: (task) => on.lock.run(async () => {
        const wait = gate;
        gate = undefined;
        await wait;
        return task();
      }),
    });
    let release: () => void = () => {};
    gate = new Promise((resolve) => (release = resolve));
    t.timers.advance(SYNC_EVERY);
    await save(t, 'One');
    t.timers.advance(SYNC_AFTER_COMMIT);
    t.timers.advance(SYNC_EVERY);
    expect(t.runs.count()).toBe(2);

    release();
    await t.runs.done();
    expect(t.runs.count()).toBe(3);
    expect((t.folder.json('dagboards/D1.dgb') as { dagboard: { tabs: unknown } }).dagboard.tabs).toEqual([{ name: 'One' }]);
  });

  it("tells onError why a scheduled sync failed, and tries again at the next", async () => {
    const onError = vi.fn();
    const t = await opened(device(), { onError });
    t.folder.edit('.dagboard/lock.json', (lock) => {
      lock.format = 4;
    });
    t.timers.advance(SYNC_EVERY);
    await t.runs.done();
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0][0]).toBeInstanceOf(RpcError);
    expect((onError.mock.calls[0][0] as RpcError).code).toBe(Code.FAILED_PRECONDITION);

    t.timers.advance(SYNC_EVERY);
    await t.runs.done();
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("syncs only when there's something to, and nothing once closed", async () => {
    const t = await opened();
    // A delete of nothing commits nothing
    await t.driver.commit({ deletes: [{ type: DAGBOARD, id: 'none' }] });
    t.timers.advance(SYNC_AFTER_COMMIT);
    expect(t.runs.count()).toBe(1);

    await save(t, 'One');
    t.driver.close();
    expect(t.timers.pending).toBe(0);
    t.timers.advance(SYNC_EVERY);
    expect(t.runs.count()).toBe(1);
  });

  it("brings the folder's changes in and writes nothing there when it's read-only, as a source's, asking only to read it", async () => {
    const writer = await opened();
    await save(writer, 'One');
    writer.timers.advance(SYNC_AFTER_COMMIT);
    await writer.runs.done();
    const { folder } = writer;
    const asked: unknown[] = [];
    vi.spyOn(folder, 'queryPermission').mockImplementation(async (...descriptor: unknown[]) => {
      asked.push(...descriptor);
      return 'granted';
    });
    const reader = tab(device(), clock, { readOnly: true });
    await reader.driver.use(folder);
    expect((await reader.store.get(DAGBOARD, 'D1')).object).toMatchObject({ tabs: [{ name: 'One' }] });

    // The folder's author changes it, and removes the lock, which a sync that writes would write again
    clock.tick();
    folder.edit('dagboards/D1.dgb', (file) => {
      (file.dagboard as { tabs: unknown }).tabs = [{ name: 'Two' }];
    });
    folder.remove('.dagboard/lock.json');
    folder.take();
    await reader.driver.sync();
    expect((await reader.store.get(DAGBOARD, 'D1')).object).toMatchObject({ tabs: [{ name: 'Two' }] });
    expect(folder.take()).toEqual([]);
    expect(folder.paths()).not.toContain('.dagboard/lock.json');
    expect(asked).toContainEqual({ mode: 'read' });
    expect(asked).not.toContainEqual({ mode: 'readwrite' });
  });
});

describe("the device's database", () => {
  const handle = { kind: 'directory', name: 'workspace' } as FolderHandle;
  const file = (path: string): SyncedFile => ({ path, hash: 'h', lastModified: 1, size: 2 });

  it('keeps the folder and the synced files, which a new choice forgets', async () => {
    const indexedDB = new IDBFactory();
    const store = new IndexedDBDeviceStore({ indexedDB });
    expect(await store.folder()).toBeUndefined();
    const choice: FolderChoice = { handle, chosen: clock.now().toISOString(), conflicts: 0, skipped: 0 };
    await store.choose(choice);
    await store.record([file('a'), file('b')]);
    await store.record([{ ...file('b'), hash: 'h2' }, file('c')], ['a']);
    await store.update({ lastSync: 'then', conflicts: 1, skipped: 2 });

    const again = new IndexedDBDeviceStore({ indexedDB });
    expect(await again.folder()).toEqual({ ...choice, lastSync: 'then', conflicts: 1, skipped: 2 });
    expect(await again.files()).toEqual([{ ...file('b'), hash: 'h2' }, file('c')]);

    await again.choose(undefined);
    expect(await again.folder()).toBeUndefined();
    expect(await again.files()).toEqual([]);
    store.close();
    again.close();
  });

  it(`is ${DEVICE_DATABASE}, beside the workspace's, which keeps its schema`, async () => {
    const indexedDB = new IDBFactory();
    const driver = new FolderDriver({ indexedDB, observe: null, timers: { setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} } });
    await driver.status();
    await driver.list(DAGBOARD);
    expect((await indexedDB.databases()).map(({ name, version }) => ({ name, version })).sort((a, b) => a.name!.localeCompare(b.name!))).toEqual([
      { name: 'microquant', version: 2 }, { name: DEVICE_DATABASE, version: 1 },
    ]);
    driver.close();
  });
});
