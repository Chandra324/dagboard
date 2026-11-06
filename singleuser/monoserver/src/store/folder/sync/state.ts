// The state a folder's sync shares between its steps (sync.ts), and the helpers they all use.

import type { Registry } from '@bufbuild/protobuf';
import type { BundleSearchMetadata, HostedRepo } from '@microquant/contracts/bundles';
import { libraryReference, type BrickIds } from '@microquant/contracts/dgb';
import type { PackedCommit, PinnedCommit } from '@microquant/contracts/repo-layout';
import { Code, RpcError } from '@microquant/contracts/rpc';
import type { DagResults } from '@microquant/contracts/shared/dag';
import type { Dagboard } from '@microquant/contracts/shared/dagboard';
import type { FunctionMetadata } from '@microquant/contracts/shared/faasd';
import type { Appearance, UserSettings } from '@microquant/contracts/shared/settings';
import type { DriveFolderRef, StorageDrive, SyncReview } from '@microquant/contracts/storage';
import { widgetFilesSha256, widgetFolderFiles, type WidgetPin } from '@microquant/contracts/widget-packages';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { sha256 } from '../../../bundles/files.ts';
import { APPEARANCE, USER_SETTINGS, type BundleFunction, type BundlePart } from '../../../bundles/format.ts';
import { decode, dgbFile, resultsPath, settingFile, snapshotFile, titleOf, type LockedWidget, type RepoLock } from '../../../bundles/repo.ts';
import { SOURCES as SOURCES_KEY, sourcesFile, type Sources } from '../../../bundles/sources.ts';
import { DAGBOARD, SETTINGS_ID, SNAPSHOT, type LockOptions } from '../../../bundles/workspace.ts';
import { FUNCTION_INFO } from '../../../registry/registry.ts';
import { widgetKey } from '../../../widgets/installed.ts';
import type { Batch, CommitResult, ObjectChange, ObjectKey, ObjectRecord, StorageDriver } from '../../driver.ts';
import type { DeviceStore, SyncedFile } from '../device.ts';
import { DriveError } from '../../drive/api.ts';
import { findFile, listFiles, named, type FileState, type FolderFile, type FolderHandle } from '../handles.ts';

/** What a sync did, by path in the folder. */
export interface SyncReport {
  /** Files written to the folder, and removed from it. */
  written: string[];
  removed: string[];
  /** Files brought into the working copy, and deleted from it. */
  imported: string[];
  deleted: string[];
  /** The conflict copies it wrote, and the copies of format 1's files when it upgraded the folder. */
  conflicts: string[];
  /** Files it left alone, since it couldn't read or write them. */
  skipped: string[];
  /** Whether another tab changed what it was bringing in, which the next sync brings instead. */
  deferred: boolean;
  /** Whether the folder keeps the workspace in format 1's layout, and waits for the user's word to upgrade it: then the sync did nothing else. */
  upgrade?: true;
  /** What the sync would delete or replace in the working copy, or a first sync add to each side, where it stopped to wait for the user's word: then it did nothing else. */
  review?: SyncReview;
  /** The files an undo brought back into the working copy, from the copies a confirmed sync kept, before it synced. */
  restored?: string[];
}

/** What the sync asks of the workspace's bundles: WorkspaceBundles gives each. */
export interface RepoServices {
  /** The names of the app's libraries, which the dagboards' files name their bricks by. */
  appLibraries(): string[];
  /** The lock of a repo with these dagboards and temporary bricks, its libraries following `options`. */
  lock(dagboards: Dagboard[], functions: BundleFunction[], options?: LockOptions): Promise<RepoLock>;
  /**
   * The git libraries' commits these dagboards pin, each library's one commit with its name, as
   * lock() gives them. Default: none, so the dagboards' files name each git library's brick by its commit.
   */
  pinnedCommits?(dagboards: Dagboard[], options?: LockOptions): Promise<PinnedCommit[]>;
  /** A `.py` brick's metadata, as its runtime reads it from its code. */
  readMetadata(code: string): Promise<FunctionMetadata>;
  /** The workspace's git objects of the git libraries' commits the dagboards pin. Default: none, so the folder carries none. */
  pinned?: PinnedObjects;
  /**
   * Takes the release of the managed Python environment the folder's lock pins, where it's newer
   * than the workspace's, as an update another device took. Default: none, as for a source's folder.
   */
  keepEnvironment?(release: string): void;
}

/** The git objects of the commits the dagboards pin, which the folder carries in PINNED_PACK, as an export does. */
interface PinnedObjects {
  /**
   * Keeps the commits of `pins` that the workspace doesn't keep yet, from the pack `pack` reads,
   * each object checked against its SHA-1, and a pin of each commit kept, which the user trusts, as
   * the import of their own backup has. Answers why each commit it can't keep is refused, by commit.
   */
  keep(pins: readonly (PinnedCommit & { tree: string })[], pack: () => Promise<Uint8Array | undefined>): Promise<Map<string, string>>;
  /**
   * A pack of the git objects the workspace keeps of these commits, and what it carries of each, its
   * tree and a local one's branch and base, by commit: none for a commit it doesn't keep.
   */
  pack(commits: readonly string[]): Promise<{ pack: Uint8Array; packed: Map<string, PackedCommit> }>;
}

export interface SyncOptions {
  folder: FolderHandle;
  /** The folder in a cloud drive that `folder` opens, if it's one, whose link its README gives. */
  drive?: DriveFolderRef<StorageDrive>;
  workingCopy: StorageDriver;
  device: DeviceStore;
  /** What a save gives the records the sync brings in: the message types, the author and the clock. */
  registry: Registry;
  author: string;
  now: () => Date;
  repo: RepoServices;
  /** Whether the user agreed to upgrade a folder in format 1's layout. */
  upgrade: boolean;
  /**
   * Whether a sync that would delete the working copy's content, or replace more than
   * SYNC_REPLACE_LIMIT of its files, stops before it, with what it would do as the report's review,
   * unless `confirmed` covers it. Default: false, as for a source, whose folder is its own.
   */
  review?: boolean;
  /**
   * Whether this is the first sync with the folder since it was chosen: with `review`, it stops
   * before it writes anything, with what it would add to the folder and to the working copy as the
   * report's review, even when it would delete nothing, unless `confirmed` covers it.
   */
  first?: boolean;
  /**
   * What the user agreed the sync may delete and replace, which it copies to `conflicts/<time>/`
   * first, or a first sync add, or, for a folder that keeps another workspace, the folder's
   * workspace, which replaces the working copy's.
   */
  confirmed?: SyncReview;
  /**
   * What the user chose to keep of the working copy, of what the sync would delete or replace: it
   * writes those to the folder instead, after copying the folder's versions it replaces to
   * `conflicts/<time>/`, as a conflict's loser is. For a first sync with a folder that keeps
   * another workspace, the working copy's workspace, which replaces the folder's.
   */
  keep?: SyncReview;
  /** Commits the batch `prepare` gives, if any, with no commit of this tab's in between. */
  commit: (prepare: () => Promise<Batch | undefined>) => Promise<CommitResult | undefined>;
  /** Hears each change the sync brings into the working copy, once it has committed. */
  heard: (change: ObjectChange) => void;
  /** Whether the driver has closed, which stops the sync. */
  closed: () => boolean;
}

// What a file holds, as the working copy keeps it
export type Part =
  | { kind: 'dagboard'; id: string; dagboard: Dagboard; searchMetadata: BundleSearchMetadata | null }
  | { kind: 'snapshot'; id: string; snapshot: DagResults }
  | { kind: 'brick'; name: string; code: string }
  | { kind: 'user'; id: string; userSettings: UserSettings }
  | { kind: 'appearance'; id: string; appearance: Appearance }
  | { kind: 'data'; path: string; bytes: Uint8Array }
  | { kind: 'sources'; sources: Sources }
  | { kind: 'widget'; pkg: WidgetPackage; pin: WidgetPin; size: number; file: Uint8Array; ref?: string; own?: boolean };

// The working copy's side of a path
export interface Local {
  /** Its object's key: none for a data file. */
  key?: ObjectKey;
  record?: ObjectRecord;
  part(): Part;
  hash: string;
  /** Its object's mtime, in ms: none for a data file. */
  time?: number;
}

// The folder's side of a path
export interface Remote {
  file: FolderFile;
  blob: FileState;
  hash?: string;
  /** Its contents, once read, and what they hold. */
  bytes?: Uint8Array;
  part?: Part;
  /** A widget's folder's files, with `file` its widget.json, and a state of them all as `blob`. */
  files?: FolderFile[];
  /** The files a widget's folder or package file holds, by path, once read. */
  contents?: Map<string, Uint8Array>;
  skipped?: boolean;
  /** A snapshot's file in the other place a snapshot is kept, which goes. */
  other?: FolderFile;
  /** Whether it's a dagboard's file that names the library's bricks by an old name, which the sync rewrites. */
  stale?: boolean;
}

// The working copy's key of what a part holds: none for a data file, which is kept by its path
export function keyOfPart(part: Part): ObjectKey | undefined {
  switch (part.kind) {
    case 'dagboard':
      return { type: DAGBOARD, id: part.id };
    case 'snapshot':
      return { type: SNAPSHOT, id: part.id };
    case 'brick':
      return { type: FUNCTION_INFO, id: part.name };
    case 'user':
      return { type: USER_SETTINGS, id: part.id };
    case 'appearance':
      return { type: APPEARANCE, id: part.id };
    case 'sources':
      return { ...SOURCES_KEY };
    case 'widget':
      return widgetKey(part.pin.name);
    case 'data':
      return undefined;
  }
}

// What a sync does with a path: removeBoth removes it from the working copy, then from the folder
export type Outcome = 'none' | 'record' | 'forget' | 'push' | 'pull' | 'removeFolder' | 'removeLocal' | 'removeBoth' | 'conflict' | 'leave';

// Where things are kept, by path or path prefix
export const DAGBOARDS = 'dagboards/';
export const SNAPSHOTS = '.dagboard/snapshots/';
export const METADATA = '.dagboard/bricks';
export const DATA = 'data/';
// Where an earlier release kept each widget's package file
export const PACKAGES = '.dagboard/widgets/';
// Format 1's folders, which only it keeps
export const FORMAT_1 = ['functions', 'snapshots', 'settings'];

// Rethrows a newer format version, naming the folder
export function newer(folder: FolderHandle, err: unknown): void {
  if (err instanceof RpcError && err.code === Code.FAILED_PRECONDITION) {
    throw new RpcError(Code.FAILED_PRECONDITION, `The folder ${folder.name} keeps a workspace of a newer release of the app, which this one can't sync: ${err.message}`);
  }
}

/** What each step of a sync shares: its options, what it found on both sides, what it decided, and what it did. */
export abstract class SyncState {
  protected readonly o: SyncOptions;
  protected readonly report: SyncReport = { written: [], removed: [], imported: [], deleted: [], conflicts: [], skipped: [], deferred: false };
  // conflicts/ folders are named by the time the sync started, with no colons for Windows
  protected readonly stamp: string;
  protected readonly appLibraries: string[];
  protected base = new Map<string, SyncedFile>();
  // Each path's state as recorded so far
  protected readonly recorded = new Map<string, SyncedFile>();
  protected readonly locals = new Map<string, Local>();
  protected readonly remotes = new Map<string, Remote>();
  // The folders the folder's listed files are in, by their paths as fold gives them, with each
  // spelling there: a disk that tells case apart can have two
  protected readonly folders = new Map<string, Set<string>>();
  protected readonly plan = new Map<string, Outcome>();
  protected conflictCopies = 0;
  // The workspace's library: the name the sync keeps, the one the user's settings had, and the one
  // pyproject.toml had, with its text, when it names one
  protected library = '';
  protected localLibrary = '';
  protected pyproject?: { file: FolderFile; blob: FileState; text?: string; library?: string };
  // How the dagboards' files name the bricks, and how they're read: by the old names too, and by
  // the libraries of the folder's lock. The sync compares a dagboard by what its bricks are, so
  // `ids` names each git library's brick by its commit, and `writeIds` writes it by its library
  // where the lock the sync writes gives that library this commit.
  protected ids!: BrickIds;
  protected readIds!: BrickIds;
  protected writeIds?: BrickIds;
  // The folder's lock's commits, those the sync's lock gives libraries, and whether the folder's
  // lock gives them other commits than the last sync's did, so a dagboard's file whose bytes are
  // the same may name other commits
  protected folderPins: PinnedCommit[] = [];
  protected libraries: PinnedCommit[] = [];
  protected lockMoved = false;
  // Whether the library has a new name, so the dagboards' files that name the old one are rewritten
  protected relabel = false;
  // The lock as the sync found it, and the widget packages it pins, by name
  protected lock?: Uint8Array;
  protected locked = new Map<string, LockedWidget>();
  // The environment release the folder's lock pins
  protected folderEnvironment?: string;
  // The package files an earlier release kept that the folder still has
  protected readonly packages = new Set<string>();
  // The dagboards whose results are kept with them, and the repo the folder is pushed to, as the
  // user's settings say after the sync
  protected committed = new Set<string>();
  protected repo?: HostedRepo;
  // What the folder holds in step with the working copy after the sync, by path, and the metadata of its bricks
  protected readonly synced = new Map<string, Part>();
  protected readonly metadata = new Map<string, FunctionMetadata>();

  constructor(options: SyncOptions) {
    this.o = options;
    this.stamp = options.now().toISOString().replace(/:/g, '-');
    this.appLibraries = options.repo.appLibraries();
  }

  // A file as it is now, or undefined when it can't be read: then the sync leaves it alone, rather
  // than take it for deleted
  protected async stat(file: FolderFile): Promise<FileState | undefined> {
    try {
      return await file.handle.getFile();
    } catch (err) {
      fatal(err);
      this.leave(file.path);
      return undefined;
    }
  }

  // A part's SHA-256, which the sync compares: its file's, or a widget's files' (widgetFilesSha256)
  protected hashOf(part: Part): Promise<string> {
    return part.kind === 'widget' ? widgetFilesSha256(part.pkg) : sha256(this.partBytes(part));
  }

  // A path's files as the repo keeps them, by path: its own, or a widget's in its folder
  protected filesOf(path: string, part: Part): Map<string, Uint8Array> {
    return part.kind === 'widget' ? widgetFolderFiles(part.pkg) : new Map([[path, this.partBytes(part)]]);
  }

  // A file's bytes as the repo keeps them, a dagboard's naming its bricks as `ids` does
  protected partBytes(part: Exclude<Part, { kind: 'widget' }>, ids = this.ids): Uint8Array {
    switch (part.kind) {
      case 'dagboard':
        return dgbFile(part, ids);
      case 'snapshot':
        return snapshotFile(part.id, part.snapshot, false).bytes;
      case 'brick':
        return new TextEncoder().encode(part.code);
      case 'user':
      case 'appearance':
        return settingFile(part).bytes;
      case 'sources':
        return sourcesFile(part.sources);
      case 'data':
        return part.bytes;
    }
  }

  // Where the folder keeps a path's file: a snapshot in `dagboards/` when its dagboard's results are kept with it
  protected placeOf(path: string): string {
    const title = path.startsWith(SNAPSHOTS) ? titleOf(path) : undefined;
    return title !== undefined && this.committed.has(title) ? resultsPath(title) : path;
  }

  // A file's bytes, or undefined when it can't be read, which skips it
  protected async bytes(file: FolderFile): Promise<Uint8Array | undefined> {
    const blob = await this.stat(file);
    return blob && new Uint8Array(await blob.arrayBuffer());
  }

  // A file's text, or undefined when it isn't UTF-8 text, which skips it
  protected async text(file: FolderFile): Promise<string | undefined> {
    const bytes = await this.bytes(file);
    try {
      return bytes && decode(file.path, bytes);
    } catch {
      this.skip(file.path);
      return undefined;
    }
  }

  // Removes a folder that has no files left the sync sees, from the folder it's in, since a
  // handle's removeEntry takes a name, not a path
  protected async removeEmpty(path: string): Promise<void> {
    try {
      if ((await listFiles(this.o.folder, path, true)).length === 0 && (await findFile(this.o.folder, path)) === undefined) {
        const names = path.split('/');
        const name = names.pop()!;
        let parent = this.o.folder;
        for (const part of names) {
          parent = await parent.getDirectoryHandle(part);
        }
        await parent.removeEntry(name, { recursive: true });
      }
    } catch (err) {
      fatal(err);
    }
  }

  // Keeps these files' states, and forgets those at `forget`, on the device
  protected async record(files: SyncedFile[], forget: string[] = []): Promise<void> {
    await this.o.device.record(files, forget);
    files.forEach((file) => this.recorded.set(file.path, file));
    forget.forEach((path) => this.recorded.delete(path));
  }

  protected state(path: string, hash: string, blob: FileState, object?: string): SyncedFile {
    return { path, hash, lastModified: blob.lastModified, size: blob.size, ...(object !== undefined && { object }), ...(blob.blob !== undefined && { blob: blob.blob }) };
  }

  // A path the sync can't take: left alone on both sides
  protected leave(path: string): void {
    this.plan.set(path, 'leave');
    this.skip(path);
  }

  protected skip(path: string): void {
    if (!this.report.skipped.includes(path)) {
      this.report.skipped.push(path);
    }
  }

  // Stops before the next write once the driver has closed
  protected check(): void {
    if (this.o.closed()) {
      throw new RpcError(Code.CANCELLED, 'The folder stopped syncing: its driver closed');
    }
  }
}


// A failure that stops the sync rather than one file: the permission to the folder went, or a
// drive's folder can't be reached, or asks the user to sign in again
export function fatal(err: unknown): void {
  if (named(err, 'NotAllowedError') || named(err, 'SecurityError') || err instanceof DriveError || err instanceof RpcError && err.code === Code.CANCELLED) {
    throw err;
  }
}

// The libraries a lock gives commits, as the device records the folder's lock's
export const librariesText = (pins: readonly PinnedCommit[]): string =>
  pins.flatMap(({ repo, commit, library }) => (library === undefined ? [] : [`${library}=${repo}@${commit}`])).sort().join(' ');

// Brick ids that read the library's old names as its new one
export function alsoNaming(ids: BrickIds, libraries: string[]): BrickIds {
  return {
    reference: (id) => ids.reference(id),
    id: (reference) => {
      const named = libraryReference(reference);
      return named !== undefined && libraries.includes(named.library) ? `_private/${named.path}` : ids.id(reference);
    },
  };
}

// Where conflicts/<time>/ keeps a copy of a path's file: a snapshot's with its dagboard's, as the
// results kept with a dagboard are, so no copy is in a hidden folder
export function keptPlace(path: string): string {
  const title = path.startsWith(SNAPSHOTS) ? titleOf(path) : undefined;
  return title === undefined ? path : resultsPath(title);
}

// The path a dagboard's snapshot is synced by
export const snapshotOf = (path: string): string => `${SNAPSHOTS}${path.slice(DAGBOARDS.length, -'.dgb'.length)}.json`;

// Whether a file in dagboards/ is one of format 1's: a dagboard's .json, which format 2 never writes
export const keptByFormat1 = (path: string): boolean => path.endsWith('.json') && !path.endsWith('.results.json');

// The working copy's key for a part of format 1, which keeps the settings under SETTINGS_ID alone
export function format1Key(part: BundlePart): ObjectKey | undefined {
  switch (part.kind) {
    case 'dagboard':
      return { type: DAGBOARD, id: part.id };
    case 'snapshot':
      return { type: SNAPSHOT, id: part.id };
    case 'function':
      return /^_private\/[^/]+$/.test(part.id) ? { type: FUNCTION_INFO, id: part.id.slice('_private/'.length) } : undefined;
    case 'user':
      return part.id === SETTINGS_ID ? { type: USER_SETTINGS, id: part.id } : undefined;
    case 'appearance':
      return part.id === SETTINGS_ID ? { type: APPEARANCE, id: part.id } : undefined;
    case 'data':
      return undefined;
  }
}

// Paths that macOS and Windows take for the same: by case and Unicode normalization
export const fold = (path: string): string => path.normalize('NFC').toLowerCase();

// The folders a path is in, outermost first: `a/b/c.py` is in `a` and `a/b`
export const foldersOf = (path: string): string[] => path.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'));
