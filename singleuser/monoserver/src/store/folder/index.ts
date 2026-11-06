// The folder's driver: the working copy in the browser, kept in step with a folder on
// the device in the workspace's repo layout, and what the device keeps of the folder.

export { DEVICE_DATABASE, IndexedDBDeviceStore, type DeviceStore, type FolderChoice, type IndexedDBDeviceStoreOptions, type SyncedFile } from './device.ts';
export { FolderDriver, SYNC_AFTER_COMMIT, SYNC_EVERY, webLock, type FolderDriverOptions, type ObserveFolder, type Timers } from './driver.ts';
export type { FileHandle, FolderHandle } from './handles.ts';
export type { RepoServices, SyncReport } from './sync.ts';
