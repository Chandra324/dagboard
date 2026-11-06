// Where the object store keeps the workspace: a driver under ObjectStore, which keeps
// sos's rules and reads and writes only through it. IndexedDB's (indexeddb.ts) keeps it in the
// browser, and a folder's (folder/) keeps that copy in step with a folder on the
// device. A driver has no transactions: a commit is one batch, all or nothing, whose puts and
// deletes can check that their object is absent or there, which every storage can promise.

import type { JsonObject } from '@bufbuild/protobuf';
import type { StorageDrive, StorageRepo, SyncReview, SyncUndo } from '@microquant/contracts/storage';
import type { ObjectMetadataJson } from './types.ts';

/** An object as the store keeps it. */
export interface ObjectRecord {
  /** The object type its bucket names, such as mq.dagboard.Dagboard. */
  type: string;
  id: string;
  /** The object, a google.protobuf.Any in the gateway's JSON, or null when the save had none. */
  object: JsonObject | null;
  metadata: ObjectMetadataJson;
}

/** An object's key: its type and id. */
export interface ObjectKey {
  type: string;
  id: string;
}

/** A data file, kept as bytes. */
export interface DataFile {
  /** Its path, such as `prices.csv`. */
  path: string;
  bytes: Uint8Array;
}

/** What a commit tells the other instances on the same storage, as sos notifies its sos-object-modification topic. */
export interface ObjectChange {
  event: 'update' | 'delete';
  type: string;
  id: string;
}

/** A record to keep, replacing any under its key. */
export interface Put {
  record: ObjectRecord;
  /** Only if no object has its key: else the batch fails, with a check of `absent`. */
  ifAbsent?: boolean;
}

/** An object to delete. Without `ifPresent`, one that isn't there is skipped. */
export interface Delete extends ObjectKey {
  /** Only if the object is there: else the batch fails, with a check of `present`. */
  ifPresent?: boolean;
}

/**
 * What a commit writes: its puts, then its deletes, then its data files, each replacing any at its
 * path. Each check sees what the batch's earlier steps wrote.
 */
export interface Batch {
  puts?: Put[];
  deletes?: Delete[];
  data?: DataFile[];
}

/** The check a failed batch failed first, and the key it failed on. */
export interface FailedCheck {
  check: 'absent' | 'present';
  key: ObjectKey;
}

/** A commit's answer: the objects it saved and deleted, in the batch's order, or the check that failed, when it wrote nothing. */
export type CommitResult = { ok: true; saved: ObjectKey[]; deleted: ObjectKey[] } | { ok: false; failed: FailedCheck };

/**
 * Where a driver keeps the workspace: in this browser, on the app's origin, or there and in a
 * folder on the device, or in a cloud drive, that it syncs with.
 */
export type StorageLocation = 'browser' | 'folder';

/** Whether the app may read and write a folder, as the File System Access API answers. */
export type FolderAccess = 'granted' | 'prompt' | 'denied';

/** A folder's driver's status: the folder, the access to it, and its last sync. */
export interface FolderStatus {
  location: 'folder';
  /** The folder's name. The API gives no path. */
  folder: string;
  /** The cloud drive the folder is in, for one that isn't on the device, or the subscriber's account. */
  drive?: StorageDrive;
  /** The repo's branch the workspace is kept in, for one on a git host. */
  repo?: StorageRepo;
  /** Whether the app may read and write it: for a drive's folder, `prompt` until the window gives a token for the drive, or once the drive refused the last. */
  access: FolderAccess;
  /** When it last synced, in RFC 3339. */
  lastSync?: string;
  /** The conflict copies in the folder's `conflicts/`. */
  conflicts: number;
  /** The files the last sync left alone, since it couldn't read or write them. */
  skipped: number;
  /** Whether the last sync found the folder gone, moved or deleted, until a sync finds it again. */
  missing?: true;
  /** Whether the folder keeps the workspace in format 1's layout, and waits for the user's word to upgrade it to the repo layout. */
  upgrade?: true;
  /** What the last sync would have deleted or replaced in the working copy, where it stopped for the user's word. */
  review?: SyncReview;
  /** What the last sync the user confirmed deleted or replaced in the working copy, which its undo brings back. */
  undo?: SyncUndo;
  /** Whether the folder on the device is a git repo too, whose history the app keeps. */
  history?: true;
  /** Whether the folder on the device has a `.git` of the user's own, which the app leaves alone. */
  ownGit?: true;
}

export type DriverStatus = { location: 'browser' } | FolderStatus;

/**
 * Where the workspace's objects and data files are kept. Records and data files read back as they
 * were committed, a view's bytes alone. A failure of the storage itself rejects, with an RpcError.
 */
export interface StorageDriver {
  /** The record under a key, or undefined. */
  get(type: string, id: string): Promise<ObjectRecord | undefined>;
  /** A type's records, by id in UTF-16 code units, as IndexedDB and bundles sort. */
  list(type: string): Promise<ObjectRecord[]>;
  /** The data files' paths, in the same order. */
  dataPaths(): Promise<string[]>;
  /** The data files, by path. */
  dataFiles(): Promise<DataFile[]>;
  /** A data file's bytes, or undefined when there's none at `path`. */
  dataFile(path: string): Promise<Uint8Array | undefined>;
  /** Writes `batch` all at once, or nothing when one of its checks fails. */
  commit(batch: Batch): Promise<CommitResult>;
  /**
   * Calls `listener` for each object that another instance on the same storage saves or deletes,
   * once its commit has committed: never for this one's commits, nor for data files. Returns the
   * unsubscribe.
   */
  watch(listener: (change: ObjectChange) => void): () => void;
  /** Where the workspace is kept. It never rejects. */
  status(): Promise<DriverStatus>;
  /** Stops hearing other instances' commits, and lets go of the storage. */
  close(): void;
}
