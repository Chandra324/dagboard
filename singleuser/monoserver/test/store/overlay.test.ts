// The overlay driver: the driver contract over a draft of an empty workspace kept by
// each driver in drivers.ts, with the other drivers on the draft as its other tabs; and what a draft
// adds: it reads the workspace with its own writes and checks against both, the workspace never
// changes, it hears another tab's commits except under the keys it has written, and closing it
// leaves the workspace's driver open.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Overlay, OverlayDriver, type DataFile, type ObjectChange, type ObjectRecord, type StorageDriver } from '../../src/store/index.ts';
import { describeStorageDriver } from './driver-contract.ts';
import { DRIVERS } from './drivers.ts';

const DAGBOARD = 'mq.dagboard.Dagboard';

const record = (id: string, variant = ''): ObjectRecord => ({
  type: DAGBOARD,
  id,
  object: { '@type': DAGBOARD, tabs: [{ name: `Main${variant}` }] },
  metadata: { hash: 'R0VUIHRoZSBzYW1lIGJ5dGVz', bytes: '9', schemaVersion: '', author: '', mtimeUtc: '2026-10-19T09:00:00Z', parentHash: '', searchMetadata: null },
});

const file = (path: string, ...bytes: number[]): DataFile => ({ path, bytes: new Uint8Array(bytes) });

const contents = async (driver: StorageDriver) => ({
  dagboards: await driver.list(DAGBOARD),
  data: (await driver.dataFiles()).map(({ path, bytes }) => [path, [...bytes]]),
});

// Lets every change that was coming arrive
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

// The workspaces' drivers, which the drafts leave open
let workspaces: StorageDriver[] = [];
afterEach(() => {
  workspaces.forEach((driver) => driver.close());
  workspaces = [];
});

// A draft answers its workspace's status
for (const { name, storage, status } of DRIVERS) {
  describeStorageDriver(`overlay (over an empty ${name} workspace)`, () => {
    const workspace = storage()();
    workspaces.push(workspace);
    const overlay = new Overlay();
    return { driver: new OverlayDriver(workspace, overlay), another: () => new OverlayDriver(workspace, overlay) };
  }, status);
}

describe.each(DRIVERS)('a draft of a workspace kept by the $name driver', ({ storage, status: kept = { location: 'browser' } }) => {
  // A draft over the workspace's driver, and another tab's driver on the workspace's storage
  function open() {
    const tab = storage();
    const workspace = tab();
    const other = tab();
    workspaces.push(workspace, other);
    return { workspace, other, draft: new OverlayDriver(workspace) };
  }

  it('reads the workspace with its own writes, and never writes to it', async () => {
    const { workspace, draft } = open();
    await workspace.commit({ puts: ['kept', 'deleted', 'replaced'].map((id) => ({ record: record(id) })), data: [file('a.csv', 1), file('c.csv', 4)] });
    const before = await contents(workspace);

    expect(await draft.commit({
      puts: [{ record: record('new') }, { record: record('replaced', ' in the draft') }],
      deletes: [{ type: DAGBOARD, id: 'deleted', ifPresent: true }],
      data: [file('a.csv', 2), file('b.csv', 3)],
    })).toEqual({ ok: true, saved: [{ type: DAGBOARD, id: 'new' }, { type: DAGBOARD, id: 'replaced' }], deleted: [{ type: DAGBOARD, id: 'deleted' }] });

    expect(await contents(draft)).toEqual({
      dagboards: [record('kept'), record('new'), record('replaced', ' in the draft')],
      data: [['a.csv', [2]], ['b.csv', [3]], ['c.csv', [4]]],
    });
    expect(await draft.get(DAGBOARD, 'deleted')).toBeUndefined();
    expect(await draft.get(DAGBOARD, 'kept')).toStrictEqual(record('kept'));
    expect(await draft.dataPaths()).toEqual(['a.csv', 'b.csv', 'c.csv']);
    // The draft's file, and the workspace's it hasn't written
    expect([...(await draft.dataFile('a.csv'))!]).toEqual([2]);
    expect([...(await draft.dataFile('c.csv'))!]).toEqual([4]);
    expect(await contents(workspace)).toEqual(before);
  });

  it("checks the workspace's objects as well as its own", async () => {
    const { workspace, draft } = open();
    await workspace.commit({ puts: [{ record: record('there') }] });

    expect(await draft.commit({ puts: [{ record: record('there', ' again'), ifAbsent: true }] }))
      .toEqual({ ok: false, failed: { check: 'absent', key: { type: DAGBOARD, id: 'there' } } });
    expect(await draft.commit({ deletes: [{ type: DAGBOARD, id: 'never', ifPresent: true }] }))
      .toEqual({ ok: false, failed: { check: 'present', key: { type: DAGBOARD, id: 'never' } } });
    // A delete of what neither has is skipped, and what the draft deleted it can create again
    expect(await draft.commit({ deletes: [{ type: DAGBOARD, id: 'there', ifPresent: true }, { type: DAGBOARD, id: 'never' }] }))
      .toEqual({ ok: true, saved: [], deleted: [{ type: DAGBOARD, id: 'there' }] });
    expect(await draft.commit({ puts: [{ record: record('there', ' again'), ifAbsent: true }] })).toMatchObject({ ok: true });
    expect(await draft.list(DAGBOARD)).toStrictEqual([record('there', ' again')]);
    expect(await workspace.list(DAGBOARD)).toStrictEqual([record('there')]);
  });

  it("sees and hears another tab's commits to the workspace, except under the keys it has written", async () => {
    const { workspace, other, draft } = open();
    await draft.commit({ puts: [{ record: record('mine') }], deletes: [{ type: DAGBOARD, id: 'gone' }] });
    await workspace.commit({ puts: [{ record: record('gone') }] });
    const heard: ObjectChange[] = [];
    draft.watch((change) => heard.push(change));

    await other.commit({ puts: [{ record: record('theirs') }, { record: record('mine', ' theirs') }] });
    await vi.waitFor(() => expect(heard).toHaveLength(1));
    await settled();
    expect(heard).toEqual([{ event: 'update', type: DAGBOARD, id: 'theirs' }]);
    expect(await draft.list(DAGBOARD)).toStrictEqual([record('gone'), record('mine'), record('theirs')]);
    expect(await workspace.get(DAGBOARD, 'mine')).toStrictEqual(record('mine', ' theirs'));
  });

  it("says where the workspace is kept, and closing it leaves the workspace's driver open", async () => {
    const { workspace, other, draft } = open();
    const status = vi.spyOn(workspace, 'status');
    await expect(draft.status()).resolves.toEqual(kept);
    expect(status).toHaveBeenCalledOnce();

    const heard = vi.fn();
    draft.watch(heard);
    draft.close();
    await other.commit({ puts: [{ record: record('after') }] });
    await settled();
    expect(heard).not.toHaveBeenCalled();
    await workspace.commit({ puts: [{ record: record('later') }] });
    expect((await workspace.list(DAGBOARD)).map(({ id }) => id)).toEqual(['after', 'later']);
  });
});
