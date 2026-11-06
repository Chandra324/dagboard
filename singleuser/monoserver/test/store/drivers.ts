// The storage drivers that the driver contract, ObjectStore's tests, mq-init's fixtures and the
// bundles' round trips run over: IndexedDB's, on an in-memory IndexedDB, the in-memory
// one in memory-driver.ts, and a folder's, with a folder in memory that it syncs only
// when told, which none of these tests do: folder.test.ts tests the syncs.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { FolderDriver, IndexedDBDriver, type DriverStatus, type StorageDriver } from '../../src/store/index.ts';
import { Lock, ManualTimers, MemoryDeviceStore } from './folder-fakes.ts';
import { MemoryFolder } from './memory-folder.ts';
import { MemoryDriver, MemoryStorage } from './memory-driver.ts';

export interface DriverKind {
  name: string;
  /** New, empty storage. Each call of what it gives opens another driver on it, as another tab does. */
  storage(): () => StorageDriver;
  /** What its status says. Default: browser. */
  status?: DriverStatus;
}

// Each storage is a database of its own name, so that its BroadcastChannel is its own too
let databases = 0;

export const DRIVERS: DriverKind[] = [
  {
    name: 'IndexedDB',
    storage: () => {
      const indexedDB = new IDBFactory();
      const name = `driver-${++databases}`;
      return () => new IndexedDBDriver({ indexedDB, name });
    },
  },
  {
    name: 'in-memory',
    storage: () => {
      const storage = new MemoryStorage();
      return () => new MemoryDriver(storage);
    },
  },
  {
    name: 'folder',
    storage: () => {
      const indexedDB = new IDBFactory();
      const name = `driver-${++databases}`;
      const device = new MemoryDeviceStore();
      device.choice = { handle: new MemoryFolder(), chosen: '2026-10-19T10:00:00.000Z', conflicts: 0, skipped: 0 };
      const lock = new Lock();
      return () => new FolderDriver({ indexedDB, name, device, exclusive: lock.run, timers: new ManualTimers(), observe: null });
    },
    status: { location: 'folder', folder: 'workspace', access: 'granted', conflicts: 0, skipped: 0 },
  },
];
