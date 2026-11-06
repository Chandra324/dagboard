// WorkspaceStorage's contract, for a backend of the single-user edition: where the
// workspace is kept, which singleuser.Storage/Status answers from the monoserver's storage driver,
// with the folder it's kept in too, whether the browser keeps it when
// storage runs low, and how much space the site uses, read from the window's StorageManager, and
// the request to keep it, which calls the backend for nothing, since the browser keeps the origin's
// data whichever side asks, and where a dagboard lives, for Share, which the backend
// answers. backend-http has no WorkspaceStorage, so describeBackendContract leaves this suite out.
// The folder's own methods need the window's picker, so backend-worker tests them.

import { describe, expect, it } from 'vitest';
import { harness, type Connection, type FakeGateway } from './gateway.ts';
import { expectRejection, failWith, STATUS } from './values.ts';

// As @microquant/contracts/storage declares it. Written out, since studio, which loads these
// suites, doesn't load that entry.
const STORAGE_STATUS = 'singleuser.Storage/Status';
const STORAGE_SHARE = 'singleuser.Storage/Share';

const USAGE = 15_780_000;
const QUOTA = 2_147_483_648;

/**
 * A window's StorageManager, in memory: whether the site's data is persisted, whether `persist()`
 * keeps it, and the estimate's sizes. It records each method called, and `fails` makes each one
 * reject. Without `persist`, it's a worker's StorageManager.
 */
export class FakeStorageManager {
  persistedNow = false;
  /** Whether `persist()` keeps the data that isn't persisted yet. */
  grants = true;
  usage: number | undefined = USAGE;
  quota: number | undefined = QUOTA;
  fails = false;
  readonly calls: string[] = [];
  readonly persist?: () => Promise<boolean>;

  constructor({ persist = true }: { persist?: boolean } = {}) {
    if (persist) {
      this.persist = async () => {
        this.called('persist');
        this.persistedNow ||= this.grants;
        return this.persistedNow;
      };
    }
  }

  async persisted(): Promise<boolean> {
    this.called('persisted');
    return this.persistedNow;
  }

  async estimate(): Promise<StorageEstimate> {
    this.called('estimate');
    return { ...(this.usage !== undefined && { usage: this.usage }), ...(this.quota !== undefined && { quota: this.quota }) };
  }

  private called(method: string): void {
    this.calls.push(method);
    if (this.fails) {
      throw new DOMException(`${method} failed`, 'UnknownError');
    }
  }
}

/** Connects an implementation to `gateway`, as Connect does, with `storage` as the window's StorageManager, or none. */
export type StorageConnect = (gateway: FakeGateway, storage: FakeStorageManager | null) => Connection;

export function storageContract(connect: StorageConnect): void {
  describe('WorkspaceStorage', () => {
    // The window's StorageManager for the next connection
    let current: FakeStorageManager | null = null;
    const setup = harness((gateway) => connect(gateway, current));

    const connectStorage = (storage: FakeStorageManager | null) => {
      current = storage;
      const { backend, gateway } = setup();
      expect(backend.storage).toBeDefined();
      gateway.answer(STORAGE_STATUS, () => ({ location: 'browser' }));
      return { storage: backend.storage!, gateway };
    };

    it("status says where the backend keeps the workspace, whether it's persisted, and the site's usage and quota, with one backend call each", async () => {
      const manager = new FakeStorageManager();
      const { storage, gateway } = connectStorage(manager);
      await expect(storage.status()).resolves.toEqual({ location: 'browser', persisted: false, usage: USAGE, quota: QUOTA });
      manager.persistedNow = true;
      await expect(storage.status()).resolves.toEqual({ location: 'browser', persisted: true, usage: USAGE, quota: QUOTA });
      expect(manager.calls).not.toContain('persist');
      expect(gateway.calls).toMatchObject([{ method: STORAGE_STATUS, body: {} }, { method: STORAGE_STATUS, body: {} }]);
    });

    it("status takes the location from the backend's answer", async () => {
      const { storage, gateway } = connectStorage(new FakeStorageManager());
      // A location this edition doesn't have yet, to show it's the backend's
      gateway.answer(STORAGE_STATUS, () => ({ location: 'elsewhere' }));
      await expect(storage.status()).resolves.toMatchObject({ location: 'elsewhere' });
    });

    it('status gives the folder the backend keeps the workspace in too, and how its syncs go, without its handle', async () => {
      const { storage, gateway } = connectStorage(new FakeStorageManager());
      const folder = { location: 'folder', folder: 'workspace', access: 'prompt', lastSync: '2026-10-19T10:00:00.000Z', conflicts: 1, skipped: 2 };
      const review = { deleted: [{ kind: 'dagboard', name: 'Prices', path: 'dagboards/Prices.dgb' }], replaced: [{ kind: 'data', name: 'a.csv', path: 'data/a.csv' }] };
      const undo = { at: '2026-10-19T09:00:00.000Z', deleted: [{ kind: 'brick', name: 'fit', path: 'workspace/fit.py' }], replaced: [] };
      gateway.answer(STORAGE_STATUS, () => ({ ...folder, missing: true, upgrade: true, review, undo, handle: { kind: 'directory', name: 'workspace' } }));
      await expect(storage.status()).resolves.toEqual({
        location: 'folder',
        folder: {
          name: 'workspace', access: 'prompt', lastSync: '2026-10-19T10:00:00.000Z', conflicts: 1, skipped: 2, missing: true, upgrade: true,
          review: { deleted: [{ kind: 'dagboard', name: 'Prices' }], replaced: [{ kind: 'data', name: 'a.csv' }] },
          undo: { at: '2026-10-19T09:00:00.000Z', deleted: [{ kind: 'brick', name: 'fit' }], replaced: [] },
        },
        persisted: false, usage: USAGE, quota: QUOTA,
      });
      gateway.answer(STORAGE_STATUS, () => ({ ...folder, lastSync: undefined }));
      await expect(storage.status()).resolves.toMatchObject({ folder: { name: 'workspace', access: 'prompt', conflicts: 1, skipped: 2 } });
      const { folder: answered } = await storage.status();
      expect(answered).not.toHaveProperty('lastSync');
      expect(answered).not.toHaveProperty('upgrade');
      expect(answered).not.toHaveProperty('review');
      expect(answered).not.toHaveProperty('undo');
    });

    it("status gives the first sync's review of a folder just chosen, with what it adds to each side, by kind and name", async () => {
      const { storage, gateway } = connectStorage(new FakeStorageManager());
      const first = {
        toFolder: [{ kind: 'dagboard', name: 'Prices', path: 'dagboards/Prices.dgb' }],
        toBrowser: [{ kind: 'widget', name: 'gauge', path: 'widgets/gauge/' }, { kind: 'settings', name: '.dagboard/settings.json', path: '.dagboard/settings.json' }],
      };
      gateway.answer(STORAGE_STATUS, () => ({
        location: 'folder', folder: 'workspace', access: 'granted', conflicts: 0, skipped: 0, review: { deleted: [], replaced: [], first },
      }));
      expect((await storage.status()).folder?.review).toEqual({
        deleted: [], replaced: [],
        first: { toFolder: [{ kind: 'dagboard', name: 'Prices' }], toBrowser: [{ kind: 'widget', name: 'gauge' }, { kind: 'settings', name: '.dagboard/settings.json' }] },
      });
    });

    it('status rejects with the Response of a failed call, and persist still asks the browser', async () => {
      const manager = new FakeStorageManager();
      const { storage, gateway } = connectStorage(manager);
      gateway.answer(STORAGE_STATUS, failWith(STATUS));
      await expectRejection(storage.status(), STATUS);
      await expect(storage.persist()).resolves.toBe(true);
      expect(manager.calls).toContain('persist');
    });

    it("status leaves out the sizes the browser doesn't give", async () => {
      const manager = new FakeStorageManager();
      manager.quota = undefined;
      const { storage } = connectStorage(manager);
      await expect(storage.status()).resolves.toEqual({ location: 'browser', persisted: false, usage: USAGE });
    });

    it('persist asks the browser, with no backend call, resolves with its answer, and status reads it after', async () => {
      const manager = new FakeStorageManager();
      const { storage, gateway } = connectStorage(manager);
      await expect(storage.persist()).resolves.toBe(true);
      expect(manager.calls).toContain('persist');
      expect(gateway.calls).toEqual([]);
      await expect(storage.status()).resolves.toMatchObject({ persisted: true });
    });

    it("persist resolves with false when the browser doesn't keep the data", async () => {
      const manager = new FakeStorageManager();
      manager.grants = false;
      const { storage } = connectStorage(manager);
      await expect(storage.persist()).resolves.toBe(false);
      await expect(storage.status()).resolves.toMatchObject({ persisted: false });
    });

    it('persist resolves with true, without asking, once the data is persisted', async () => {
      const manager = new FakeStorageManager();
      manager.persistedNow = true;
      const { storage } = connectStorage(manager);
      await expect(storage.persist()).resolves.toBe(true);
      expect(manager.calls).not.toContain('persist');
    });

    it('without a StorageManager, the workspace is not persisted, with no sizes, and persist resolves with false', async () => {
      const { storage } = connectStorage(null);
      await expect(storage.status()).resolves.toEqual({ location: 'browser', persisted: false });
      await expect(storage.persist()).resolves.toBe(false);
    });

    it("with a worker's StorageManager, which has no persist, persist resolves with false", async () => {
      const { storage } = connectStorage(new FakeStorageManager({ persist: false }));
      await expect(storage.persist()).resolves.toBe(false);
      await expect(storage.status()).resolves.toEqual({ location: 'browser', persisted: false, usage: USAGE, quota: QUOTA });
    });

    it("share asks the backend where the dagboard lives, by its title, and resolves with its answer", async () => {
      const { storage, gateway } = connectStorage(new FakeStorageManager());
      const git = {
        where: 'git', folder: 'dagboards', saved: true, branch: 'main', head: 'a'.repeat(40), remote: 'https://github.com/ada/dagboards.git',
        pushed: 'b'.repeat(40), upstream: true, headPushed: false, inPushed: true, uncommitted: ['dagboards/Prices.dgb'],
      };
      gateway.answer(STORAGE_SHARE, () => git);
      await expect(storage.share!('Prices')).resolves.toEqual(git);
      gateway.answer(STORAGE_SHARE, () => ({ where: 'browser' }));
      await expect(storage.share!('Prices')).resolves.toEqual({ where: 'browser' });
      expect(gateway.callsTo(STORAGE_SHARE).map(({ body }) => body)).toEqual([{ dagboard: 'Prices' }, { dagboard: 'Prices' }]);
      gateway.answer(STORAGE_SHARE, failWith(STATUS));
      await expectRejection(storage.share!('Prices'), STATUS);
    });

    it('with a StorageManager that fails, the workspace is not persisted, with no sizes, and persist resolves with false', async () => {
      const manager = new FakeStorageManager();
      manager.fails = true;
      const { storage } = connectStorage(manager);
      await expect(storage.status()).resolves.toEqual({ location: 'browser', persisted: false });
      await expect(storage.persist()).resolves.toBe(false);
    });
  });
}
