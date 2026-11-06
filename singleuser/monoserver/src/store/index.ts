// The object store: sos's SimpleObjectStore for one user, over a storage driver,
// IndexedDB's by default or a folder's, drafts of the workspace over an
// overlay, and of no workspace, and its gateway methods for the port router.

export { readAny, SHARED_TYPES, type PackedObject } from './any.ts';
export { DATA, MIGRATIONS, OBJECTS, openDatabase, SCHEMA_VERSION, type Migration } from './database.ts';
export type {
  Batch, CommitResult, Delete, DriverStatus, FailedCheck, FolderAccess, FolderStatus, Put, StorageDriver, StorageLocation,
} from './driver.ts';
export {
  DEVICE_DATABASE, FolderDriver, IndexedDBDeviceStore, SYNC_AFTER_COMMIT, SYNC_EVERY, type DeviceStore, type FileHandle, type FolderChoice,
  type FolderDriverOptions, type FolderHandle, type IndexedDBDeviceStoreOptions, type ObserveFolder, type RepoServices, type SyncedFile, type SyncReport,
  type Timers,
} from './folder/index.ts';
export { deterministicBinary, objectHash } from './hash.ts';
export { changesChannel, IndexedDBDriver, type IndexedDBDriverOptions } from './indexeddb.ts';
export {
  objectId, ObjectStore, prepareRecord, type DataFile, type ObjectChange, type ObjectKey, type ObjectRecord, type ObjectStoreOptions, type SaveRequest,
  type WriteBatch,
} from './object-store.ts';
export { EmptyDriver, Overlay, OverlayDriver } from './overlay.ts';
export { builtWithKey, DAGBOARD, ObjectStoreService, previewKey, PRIVATE_BUCKET, ROOT_ORG, SNAPSHOT } from './service.ts';
export { StorageService } from './storage-service.ts';
export type {
  NamedObjectMetadataJson, ObjectMetadataJson, ObjectResponseJson, ObjectsMetadataJson, SearchMetadataJson,
} from './types.ts';
