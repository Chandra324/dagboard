// The single-user edition's Storage methods: where the monoserver's object store
// keeps the workspace, as its storage driver says, and, where the browser lets a page keep it in a
// folder on the device too, the methods that choose the folder, go back to the
// browser alone and sync. The app's backend-worker calls them and the monoserver serves them, over
// the postMessage RPC (rpc.ts), as Bundles' are (bundles.ts): they have no gateway method and no
// proto, so their names are in the `singleuser.` package. A folder crosses the port as its
// FileSystemDirectoryHandle, which postMessage copies as it copies bytes. Share says where a
// dagboard lives, for the link that opens it there. The cloud drives the workspace can be
// kept in are named here too, with the methods that give the monoserver the window's
// token for one, list the folders in the app's own folder there and keep the workspace in one. A
// subscriber's dagboard.ai account is one more such place: the account service's
// storage, which the window gives the monoserver the subscriber's Firebase ID token for. A repo
// on GitHub is one more place: the workspace is kept on one of its branches, as flat files
// in the repo layout, with the user's own token for the host, which the window gives the monoserver.
// A write the browser refuses for want of storage carries a reason of its own, STORAGE_FULL, which
// the app says in the user's language.
//
// Both ends are here because backend-worker and the monoserver may share only the contracts.

const SERVICE = 'singleuser.Storage';

/** StorageStatusRequest → StorageStatus. */
export const STORAGE_STATUS = `${SERVICE}/Status`;
/**
 * UseFolderRequest → StorageStatus: keeps the workspace in the folder too, from now on, and syncs it
 * at once. That first sync stops before it writes anything, with what it would add to the folder
 * and to the browser as the status's `review`, until a Sync with `confirm`.
 */
export const STORAGE_USE_FOLDER = `${SERVICE}/UseFolder`;
/** UseBrowserRequest → StorageStatus: keeps the workspace in the browser only, and leaves the folder its files. */
export const STORAGE_USE_BROWSER = `${SERVICE}/UseBrowser`;
/**
 * SyncFolderRequest → StorageStatus: syncs the folder now, as once the window has its access again,
 * and with `upgrade`, upgrades a folder in the earlier releases' layout first. A sync that would
 * delete or replace the user's work in the browser stops first, and says so in the status's
 * `review`, until a Sync with `confirm`, or with `keep`, which writes the browser's versions back to
 * the folder instead. So does the first sync with a folder just chosen, which says what it would add
 * to each side, or that the folder keeps another workspace, of which `keep` keeps this browser's and
 * `confirm` the folder's. A Sync with `undo` undoes the last one confirmed, which the status's `undo`
 * names.
 */
export const STORAGE_SYNC = `${SERVICE}/Sync`;
/**
 * FolderHistoryRequest → StorageStatus: starts or stops keeping the git history of the folder on
 * the device that the workspace is kept in, from the next sync. Turning it off leaves the
 * folder's `.git` as it is.
 */
export const STORAGE_FOLDER_HISTORY = `${SERVICE}/FolderHistory`;
/** TabVisibility → {}: whether the tab is shown, which only its window knows, and which the syncs follow. */
export const STORAGE_VISIBLE = `${SERVICE}/Visible`;
/**
 * StorageChangesRequest → a stream of StorageChanges: the workspace's objects that change under
 * the window, as a sync brings in what changed in the folder, or another tab saves, so the
 * window reads them again. The first answer comes once the monoserver listens.
 */
export const STORAGE_CHANGES = `${SERVICE}/Changes`;
/**
 * ShareRequest → ShareCheck: where the dagboard lives, for its link. A folder the app may
 * write syncs first, so the check sees the dagboard as saved.
 */
export const STORAGE_SHARE = `${SERVICE}/Share`;

/**
 * DriveTokenRequest → {}: the access token the window has for a cloud drive, or the
 * subscriber's ID token for their account, which the monoserver holds in memory only, or
 * none once the user signs out. A folder in the drive syncs at once with a new one.
 */
export const STORAGE_DRIVE_TOKEN = `${SERVICE}/DriveToken`;
/** DriveFoldersRequest → DriveFolders: the folders in the app's own folder in a cloud drive, which the workspace can be kept in. */
export const STORAGE_DRIVE_FOLDERS = `${SERVICE}/DriveFolders`;
/**
 * UseDriveRequest → StorageStatus: keeps the workspace in a folder in a cloud drive too, from now
 * on, a new one in the app's own folder or one there already, and syncs it at once, as UseFolder does.
 */
export const STORAGE_USE_DRIVE = `${SERVICE}/UseDrive`;

/**
 * RepoTokenRequest → {}: the user's own token for a git host, which the monoserver holds in
 * memory only, or none once the user removes it. A repo on the host syncs at once with a new one.
 * With a path, a private source's own token for its repo alone.
 */
export const STORAGE_REPO_TOKEN = `${SERVICE}/RepoToken`;
/**
 * UseRepoRequest → StorageStatus: keeps the workspace in a branch of a repo on a git host too, from
 * now on, and syncs it at once, as UseFolder does: an empty repo gets the workspace, and one that
 * keeps a workspace is merged with it, once the user confirms the first sync's review, or, where
 * it keeps another workspace, which the review says, gives way to the one the user keeps.
 */
export const STORAGE_USE_REPO = `${SERVICE}/UseRepo`;

/** No fields yet. */
export type StorageStatusRequest = Record<string, never>;

/**
 * Where a driver keeps the workspace: in this browser, the origin's IndexedDB, or there and in a
 * folder on the device that it syncs with.
 */
export type StorageLocation = 'browser' | 'folder';

/** Whether the app may read and write the folder, as the File System Access API answers. */
export type FolderAccess = 'granted' | 'prompt' | 'denied';

/**
 * A folder the user chose: a FileSystemDirectoryHandle, typed by what both ends read of it here,
 * since the contracts have no DOM types.
 */
export interface StorageFolderHandle {
  readonly kind: 'directory';
  readonly name: string;
}

/** The workspace in this browser alone. */
export interface BrowserStorageStatus {
  location: 'browser';
}

/** The workspace in this browser, and in a folder on the device that it syncs with. */
export interface FolderStorageStatus {
  location: 'folder';
  /** The folder's name. The API gives no path. */
  folder: string;
  /** The cloud drive the folder is in, for one that isn't on the device, or the subscriber's account. */
  drive?: StorageDrive;
  /** The repo and branch the workspace is kept in, for one on a git host: then `folder` is the repo's `<host>/<path>`. */
  repo?: StorageRepo;
  /** Whether the app may read and write it: for a drive's folder, or a repo, `prompt` until the window gives a token for the drive, or once the drive refused the last. */
  access: FolderAccess;
  /** When it last synced, in RFC 3339. */
  lastSync?: string;
  /** The conflict copies in the folder's `conflicts/`. */
  conflicts: number;
  /** The files the last sync left alone, since it couldn't read or write them. */
  skipped: number;
  /** Whether the last sync found the folder gone, moved or deleted, until a sync finds it again. */
  missing?: true;
  /**
   * Whether the folder keeps the workspace in the earlier releases' layout, bundle format 1, so it
   * doesn't sync until the user agrees to upgrade it to the workspace's repo layout, format 3:
   * a Sync with `upgrade` does, after copying the old files to its `conflicts/`.
   */
  upgrade?: true;
  /**
   * What the last sync would have deleted or replaced in this browser, where it stopped before
   * doing any of it to wait for the user's word: a Sync with `confirm` does it, after copying what
   * it deletes or replaces to the folder's `conflicts/`, and a Sync with `keep` keeps this browser's
   * versions instead, which it writes back to the folder. Until then, the folder doesn't sync.
   */
  review?: SyncReview;
  /**
   * What the last sync the user confirmed deleted or replaced in this browser, which a Sync with
   * `undo` brings back from the copies it kept in the folder's `conflicts/`: until the next sync the
   * user confirms, which keeps its own, or the undo.
   */
  undo?: SyncUndo;
  /** Whether the folder on the device is a git repo too, whose history the app keeps, with a commit per sync that changes it. */
  history?: true;
  /** Whether the folder on the device has a `.git` of the user's own, which the app leaves alone, so it keeps no history there. */
  ownGit?: true;
  /** The folder's handle, which the window asks for access again with. A draft's status has none. */
  handle?: StorageFolderHandle;
}

/** What a sync would delete, replace or add: a dagboard, a brick, a widget, a data file or the settings. */
export interface SyncChange {
  kind: 'dagboard' | 'brick' | 'widget' | 'data' | 'settings';
  /** The dagboard's title, the brick's or the widget's name, the data file's path in `data/`, or the settings file's path. */
  name: string;
  /** Its path in the folder, such as `dagboards/Prices.dgb`. */
  path: string;
}

/**
 * A sync that stops for the user's word: one that would delete in this browser what the folder no
 * longer has, which the user didn't delete here, or replace more than SYNC_REPLACE_LIMIT of this
 * browser's files with the folder's, or the first sync with a folder just chosen.
 */
export interface SyncReview {
  deleted: SyncChange[];
  replaced: SyncChange[];
  /**
   * Set for the first sync with the folder the workspace is kept in, from when it was chosen, which
   * always stops to say what it adds to each side, even when it deletes nothing: then `deleted` and
   * `replaced` are empty, and a Sync with `keep` doesn't apply, but to a folder that keeps another
   * workspace.
   */
  first?: SyncFirst;
}

/** What a first sync adds to the folder, from this browser, and to this browser, from the folder. */
export interface SyncFirst {
  toFolder: SyncChange[];
  toBrowser: SyncChange[];
  /**
   * Set when the folder keeps another workspace: both it and this browser have dagboards, bricks,
   * widgets or data files, and none of them is the same on both sides, so the sync merges nothing
   * and the user keeps one of the two. `toFolder` is then this browser's workspace, which a Sync
   * with `keep` writes to the folder in place of the folder's, and `toBrowser` the folder's, which a
   * Sync with `confirm` brings into this browser in place of this browser's, after copying what
   * each replaces or removes to the folder's `conflicts/`. The settings files follow the side kept
   * where both have them, and data files stay in this browser, which never deletes them.
   */
  another?: true;
}

/** What a confirmed sync deleted and replaced in this browser, which its undo brings back, and when it did. */
export interface SyncUndo extends SyncReview {
  /** When the sync ran, in RFC 3339. */
  at: string;
}

/** The most files of this browser's that a sync replaces with the folder's before it asks. */
export const SYNC_REPLACE_LIMIT = 20;

/** Where the workspace is kept, as the object store's driver says. */
export type StorageStatus = BrowserStorageStatus | FolderStorageStatus;

export interface UseFolderRequest {
  /** The folder the window's picker gave, which the app may read and write. */
  folder: StorageFolderHandle;
  /**
   * Whether the folder is a git repo too, whose history the app keeps in its `.git`, a commit per
   * sync that changes it. Default: true. A folder with a `.git` of the user's own gets none.
   */
  history?: boolean;
}

export interface FolderHistoryRequest {
  /** Whether the app keeps the folder's git history, a commit per sync that changes it. */
  history: boolean;
}

/** No fields. */
export type UseBrowserRequest = Record<string, never>;

export interface SyncFolderRequest {
  /** Upgrades a folder whose status says `upgrade` to the repo layout before syncing it. */
  upgrade?: boolean;
  /**
   * Does what the status's `review` says, once the user agreed: deletes and replaces those, after
   * copying them to the folder's `conflicts/`, or, for a first sync, adds those to each side, or
   * keeps the folder's workspace where it keeps another one. A sync that would delete, replace or
   * first add anything else stops again, with the new review.
   */
  confirm?: boolean;
  /**
   * Keeps this browser's versions of what the status's `review` names, once the user chose to: the
   * sync writes those it would delete back to the folder, as a first sync does, and those it would
   * replace over the folder's, after copying the folder's versions to its `conflicts/`, so the next
   * sync has nothing to ask, or keeps this browser's workspace where the first sync's folder keeps
   * another one. A sync that would delete or replace anything else stops again, with the new
   * review. Not with `confirm`.
   */
  keep?: boolean;
  /**
   * Undoes the last sync the user confirmed, as the status's `undo` says: brings back in this browser
   * what it deleted or replaced, from the copies in the folder's `conflicts/`, but what changed in
   * this browser since, and then syncs, which writes them back to the folder, after copying the
   * folder's versions it replaces to `conflicts/`.
   */
  undo?: boolean;
}

export interface TabVisibility {
  shown: boolean;
}

/** No fields. */
export type StorageChangesRequest = Record<string, never>;

export interface StorageChanges {
  /** The workspace's bricks that changed since the last answer, by their ids, such as `_private/double`. */
  bricks: string[];
  /** The workspace's dagboards that changed since the last answer, by their buckets and ids, such as `_private/Prices`. */
  dagboards?: string[];
  /** Set on the first answer alone, once the monoserver listens: anything may have changed before, so the window reads it all again. */
  listening?: true;
  /** Set when another tab added, changed or removed a source, so the window reads the sources again, and all the bricks and dagboards they show. */
  sources?: true;
  /** Set when another tab installed or removed a widget package, or changed their sources or the publishers allowed, so the window lists them again. */
  widgets?: true;
  /** Set when a sync stopped to ask the user, or no longer needs to, so the window reads the storage's status again. */
  status?: true;
}

export interface ShareRequest {
  /** The dagboard's id, its title. */
  dagboard: string;
  /**
   * The bucket it's kept in: a source the user added, by its namespace, whose place the answer is,
   * or the workspace's, `_private`, as without one.
   */
  bucket?: string;
}

/** The dagboard in this browser alone, where no one else can open it. */
export interface BrowserShare {
  where: 'browser';
}

/** The dagboard in a folder that isn't a git repo, or that the app may not read until the user allows it again. */
export interface FolderShare {
  where: 'folder';
  /** The folder's name. The API gives no path. */
  folder: string;
  access: FolderAccess;
  /** Whether the folder has the dagboard's `.dgb`, which its link needs: none while the app may not read the folder. */
  saved?: boolean;
}

/** The dagboard in a folder that's a git repo's working tree, as git last left it. */
export interface GitShare {
  where: 'git';
  folder: string;
  /** Whether the folder has the dagboard's `.dgb`. */
  saved: boolean;
  /** The branch HEAD names, or none when it's detached. */
  branch?: string;
  /** The commit HEAD is at, or none before the first commit. */
  head?: string;
  /** The URL of the remote the branch pushes to, as the repo's config gives it without the token or password it may carry, or none without one. */
  remote?: string;
  /** The commit of the branch that the remote had when git last pushed or fetched, if any. */
  pushed?: string;
  /**
   * Whether the config names the branch's upstream, its remote and its branch there, as `git push -u`
   * sets them, so that a bare `git push` pushes it. A push without `-u` leaves the remote's
   * copy, `pushed`, but no upstream.
   */
  upstream: boolean;
  /** Whether the remote had HEAD's commit then: the pushed commit is HEAD's, or comes after it. */
  headPushed: boolean;
  /** Whether the pushed commit holds the dagboard. */
  inPushed: boolean;
  /**
   * The dagboard's files whose folder copy isn't the one HEAD's commit holds, changed, new or
   * removed, by their paths in the repo: its `.dgb` and its results, and its library's files.
   */
  uncommitted: string[];
}

/**
 * The dagboard in a folder in a cloud drive, by the drive's id for it, whose link opens it
 * there for whoever the user shares the folder with, through the drive's own sharing.
 */
export interface DriveShare {
  where: 'drive';
  /** The drive, or the subscriber's account, whose folders only they open. */
  drive: StorageDrive;
  /** The drive's id for the folder. */
  id: string;
  /** The folder's name. */
  folder: string;
  /** `prompt` until the window gives a token for the drive. */
  access: FolderAccess;
  /** Whether the folder has the dagboard's `.dgb`, which its link needs: none while the app may not read the folder. */
  saved?: boolean;
}

/**
 * The dagboard in a branch of a repo on a git host that the workspace is kept in, whose link
 * opens it from the repo for whoever the repo lets read it.
 */
export interface RepoShare {
  where: 'repo';
  repo: StorageRepo;
  /** `prompt` until the window gives a token for the host. */
  access: FolderAccess;
  /** Whether the branch has the dagboard's `.dgb`, which its link needs: none while the app may not read the repo. */
  saved?: boolean;
  /** The branch's commit as the app last synced it, which a link can pin. */
  commit?: string;
}

/** Where a dagboard lives, for its link. */
export type ShareCheck = BrowserShare | FolderShare | GitShare | DriveShare | RepoShare;

/**
 * The cloud drives the workspace can be kept in, and that drive items shared with the user open
 * from: Google Drive, with the `drive.file` scope, OneDrive, through Microsoft
 * Graph's app folder, and Dropbox's app folder.
 */
export type DriveProvider = 'google-drive' | 'onedrive' | 'dropbox';

export const DRIVE_PROVIDERS: readonly DriveProvider[] = ['google-drive', 'onedrive', 'dropbox'];

/**
 * A subscriber's dagboard.ai account, as a place to keep the workspace in a folder of, as in a
 * cloud drive: the account service's storage (account-storage.ts), which the user
 * signs in to with their account, and which only they open, from any browser they sign in to.
 */
export const ACCOUNT_DRIVE = 'dagboard';

/** Where the workspace can be kept in a folder that isn't on the device: a cloud drive, or the subscriber's account. */
export type StorageDrive = DriveProvider | typeof ACCOUNT_DRIVE;

export const STORAGE_DRIVES: readonly StorageDrive[] = [...DRIVE_PROVIDERS, ACCOUNT_DRIVE];

/** Each drive's name, and the account's, as the app shows it in a sentence. */
export const DRIVE_NAMES: Readonly<Record<StorageDrive, string>> = {
  'google-drive': 'Google Drive', onedrive: 'OneDrive', dropbox: 'Dropbox', [ACCOUNT_DRIVE]: 'your dagboard.ai account',
};

/**
 * The app's page that each drive's sign-in sends the user back to, under the app's base, which
 * answers the window that opened the sign-in on DRIVE_SIGN_IN_CHANNEL, with the sign-in's
 * parameters, the `state` it was opened with among them.
 */
export const DRIVE_SIGN_IN_PAGE = 'drive-sign-in.html';

/** The BroadcastChannel the sign-in page answers on. */
export const DRIVE_SIGN_IN_CHANNEL = 'microquant-drive-sign-in';

/**
 * A folder in a cloud drive, by the drive's id for it, with its name when it was chosen: in one of
 * StorageDrive's for the workspace's folder, which may be in the subscriber's account too.
 */
export interface DriveFolderRef<D extends StorageDrive = DriveProvider> {
  drive: D;
  id: string;
  name: string;
}

export interface DriveTokenRequest {
  drive: StorageDrive;
  /** The access token, or none to forget the last. */
  token?: string;
}

export interface DriveFoldersRequest {
  drive: StorageDrive;
}

export interface DriveFolders {
  /** The folders in the app's own folder, or the account's top folder, by name. */
  folders: DriveFolderRef<StorageDrive>[];
}

/** A folder in the app's own folder, or the account's top folder: one there, by its id, or a new one, by its name. */
export type UseDriveRequest = { drive: StorageDrive; id: string } | { drive: StorageDrive; name: string };

/**
 * A git server the user names by its URL, as its origin: `https://` on any host, or
 * `http://` on the device itself, since the browser lets the app's HTTPS page reach plain HTTP on
 * localhost alone. The app reaches it over git's smart HTTP protocol.
 */
export type GitServer = `https://${string}` | `http://${string}`;

/** The git hosts a repo the workspace is kept in may be on: GitHub and GitLab, as HostedRepo names them, or a git server by its URL. */
export type RepoHost = 'github.com' | 'gitlab.com' | GitServer;

// The hosts a server may be on over plain HTTP, as URL writes them
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

/**
 * The git server a URL names, as its origin, or undefined for a URL the app can't reach a server
 * at: one that isn't `https://`, or `http://` on the device, or that holds a user name or password.
 */
export function gitServer(url: string): GitServer | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return undefined;
  }
  const reachable = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && LOOPBACK.includes(parsed.hostname));
  return reachable && parsed.username === '' && parsed.password === '' ? (parsed.origin as GitServer) : undefined;
}

/** Whether the host is a git server by its URL, as gitServer() names one, rather than GitHub or GitLab. */
export const isGitServer = (host: unknown): host is GitServer => typeof host === 'string' && gitServer(host) === host;

/** A branch of a repo on a git host, which the workspace is kept in. */
export interface StorageRepo {
  host: RepoHost;
  /** The repo's path there: `<owner>/<name>`, or on a git server by its URL, the path of the repo's URL, such as `ada/dagboards.git`. */
  path: string;
  branch: string;
}

export interface RepoTokenRequest {
  host: RepoHost;
  /**
   * A private source's repo on GitHub or GitLab, `<owner>/<name>`: the token is then that
   * source's own, which its reads send ahead of the host's, and no sync of the workspace sends.
   * Default: the token is the host's.
   */
  path?: string;
  /** The token, or none to forget the last. */
  token?: string;
}

export interface UseRepoRequest {
  host: RepoHost;
  path: string;
  /** The branch, which must be there. Default: the repo's default branch. */
  branch?: string;
}

/**
 * The largest file a repo the workspace is kept in takes, under GitHub's 100 MB refusal: a
 * larger one stays in the browser alone, and the sync counts it as skipped.
 */
export const REPO_FILE_LIMIT = 50 * 1024 * 1024;

/** The domain of the google.rpc.ErrorInfo that the refusals of the browser's own storage carry. */
export const BROWSER_STORAGE_ERROR_DOMAIN = 'singleuser.browser-storage';
/**
 * RESOURCE_EXHAUSTED: the browser refused a write because the site has used all the storage it
 * may keep, as in a private window, whose limit is small, or on a device short of space.
 */
export const STORAGE_FULL = 'STORAGE_FULL';

/**
 * Whether `err` is the browser's refusal of a write for want of storage: a QuotaExceededError,
 * as IndexedDB, the Cache API and Web Storage reject with, or any DOMException of that name or
 * with its legacy code, 22. Its message is often empty, so it says nothing to show.
 */
export function isQuotaExceeded(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const { name, code } = err as { name?: unknown; code?: unknown };
  return name === 'QuotaExceededError' || (code === 22 && typeof DOMException !== 'undefined' && err instanceof DOMException);
}
