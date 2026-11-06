// The single-user edition's Storage methods over the object store, for the port
// router: where its driver keeps the workspace, and, over a folder's driver, the
// methods that choose the folder, go back to the browser alone, sync now and follow the tab's
// visibility, and turn the folder's git history on or off, and where a dagboard lives, for Share. With the cloud drives,
// the window gives it the token it has for a drive, and it lists the folders in the app's own
// folder in the drive and keeps the workspace in one, whose dagboards Share gives a drive's link. A
// subscriber's account is one more drive, whose token is their ID token, and whose
// folders no one else opens. The window gives it the user's token for a git host too, and it keeps
// the workspace in a branch of a repo there, whose dagboards Share gives the repo's link. They're `singleuser.Storage/<Method>`, with
// no gateway method or proto (@microquant/contracts/storage), as Bundles' are. Its Changes stream
// tells the window which bricks and dagboards a sync brought in, or another tab saved, so an open
// brick's page shows what runs, and an open dagboard what's saved.

import { hostedRepo } from '@microquant/contracts/bundles';
import { Code, RpcError, type CallContext } from '@microquant/contracts/rpc';
import { FunctionInfoSchema } from '@microquant/contracts/shared/faasd';
import { BROWSER_NAMESPACE } from '@microquant/contracts/sources';
import {
  DRIVE_NAMES, isGitServer, STORAGE_CHANGES, STORAGE_DRIVE_FOLDERS, STORAGE_DRIVE_TOKEN, STORAGE_DRIVES, STORAGE_FOLDER_HISTORY, STORAGE_REPO_TOKEN, STORAGE_SHARE, STORAGE_STATUS,
  STORAGE_SYNC, STORAGE_USE_BROWSER, STORAGE_USE_DRIVE, STORAGE_USE_FOLDER, STORAGE_USE_REPO, STORAGE_VISIBLE, type DriveFolders, type DriveFoldersRequest,
  type DriveTokenRequest, type FolderHistoryRequest, type RepoHost, type RepoTokenRequest, type ShareCheck, type ShareRequest, type StorageChanges, type StorageDrive,
  type StorageStatus, type SyncFolderRequest, type TabVisibility, type UseDriveRequest, type UseFolderRequest, type UseRepoRequest,
} from '@microquant/contracts/storage';
import { dgbPath } from '../bundles/repo.ts';
import { CASELESS, type DriveItem, type Drives } from './drive/index.ts';
import type { FolderDriver } from './folder/index.ts';
import { findFile, type FolderHandle } from './folder/handles.ts';
import { checkShare } from './folder/share.ts';
import type { SourcesChange } from '../sources/sources.ts';
import { isWidgetObject } from '../widgets/sources.ts';
import type { ObjectChange, ObjectStore } from './object-store.ts';
import { RepoFolder } from './repo/folder.ts';
import type { Repos } from './repo/repos.ts';
import { DAGBOARD, PRIVATE_BUCKET } from './service.ts';

/** The sources the user added whose folders sync, which the workspace can't be kept in too, since two syncs would write them. */
export interface SourceFolders {
  /** The title of the source whose folder on the device is `folder`, or undefined for none. */
  folder(folder: FolderHandle): Promise<string | undefined>;
  /** The title of the source whose folder in a drive is `drive`'s, or undefined for none. */
  drive(drive: { drive: string; id: string }): Promise<string | undefined>;
  /** Where the dagboard of the source the user added with the namespace `bucket` lives, for Share's link (Sources.share). */
  share?(bucket: string, dagboard: string): Promise<ShareCheck>;
  /** Calls `listener` with each change made to the sources elsewhere (Sources.onChange). Returns the unsubscribe. */
  onChange?(listener: (change: SourcesChange) => void): () => void;
}

export class StorageService {
  private readonly store: ObjectStore;
  private readonly folder?: FolderDriver;
  private readonly drives?: Drives;
  private readonly repos?: Repos;
  private readonly sources?: SourceFolders;

  /**
   * Over `store`, and `folder`, its driver, when the workspace may be kept in a folder too, in a
   * folder in `drives` and in a repo of `repos`, but in none of `sources`' folders.
   */
  constructor(store: ObjectStore, folder?: FolderDriver, drives?: Drives, repos?: Repos, sources?: SourceFolders) {
    this.store = store;
    this.folder = folder;
    this.drives = folder && drives;
    this.repos = folder && repos;
    this.sources = sources;
  }

  /** The methods served, each from a request body to its answer. */
  methods(): Record<string, (body: unknown) => Promise<unknown>> {
    return {
      [STORAGE_STATUS]: () => this.status(),
      [STORAGE_USE_FOLDER]: (body) => this.useFolder(body as UseFolderRequest),
      [STORAGE_USE_BROWSER]: () => this.useBrowser(),
      [STORAGE_SYNC]: (body) => this.sync(body as SyncFolderRequest | undefined),
      [STORAGE_FOLDER_HISTORY]: (body) => this.folderHistory(body as FolderHistoryRequest),
      [STORAGE_VISIBLE]: async (body) => {
        this.folder?.visible((body as TabVisibility | undefined)?.shown !== false);
        return {};
      },
      [STORAGE_SHARE]: (body) => this.share(body as ShareRequest),
      [STORAGE_DRIVE_TOKEN]: async (body) => {
        this.driveToken(body as DriveTokenRequest);
        return {};
      },
      [STORAGE_DRIVE_FOLDERS]: (body) => this.driveFolders(body as DriveFoldersRequest),
      [STORAGE_USE_DRIVE]: (body) => this.useDrive(body as UseDriveRequest),
      [STORAGE_REPO_TOKEN]: async (body) => {
        this.repoToken(body as RepoTokenRequest);
        return {};
      },
      [STORAGE_USE_REPO]: (body) => this.useRepo(body as UseRepoRequest),
    };
  }

  /** The streamed methods, each from a request body and its call to its answers. */
  streams(): Record<string, (body: unknown, context: CallContext) => AsyncIterable<unknown>> {
    return { [STORAGE_CHANGES]: (_body, { signal }) => this.changes(signal) };
  }

  /**
   * The workspace's bricks and dagboards that change under the window, and those of the sources
   * open beside it: those a sync brings in from a folder, and those another tab saves, which the
   * stores hear, and whether another tab changed the sources themselves, or the installed widget
   * packages, their sources or the publishers allowed, or a sync stopped for the user's word, or no
   * longer needs it, until `signal` aborts.
   * The first answer says it listens, and each other names what was heard since the last.
   */
  async *changes(signal: AbortSignal): AsyncGenerator<StorageChanges> {
    const heard = new Set<string>();
    const heardDagboards = new Set<string>();
    let sourcesChanged = false;
    let widgetsChanged = false;
    let statusChanged = false;
    let wake: (() => void) | undefined;
    const hear = (bucket: string, { type, id }: ObjectChange) => {
      const kind = type === FunctionInfoSchema.typeName ? heard : type === DAGBOARD ? heardDagboards : undefined;
      if (kind !== undefined) {
        kind.add(`${bucket}/${id}`);
        wake?.();
      }
    };
    const unhear = this.store.onChange((change) => {
      if (isWidgetObject(change)) {
        widgetsChanged = true;
        wake?.();
      } else {
        hear(PRIVATE_BUCKET, change);
      }
    });
    const unhearSources = this.sources?.onChange?.((change) => {
      if ('sources' in change) {
        sourcesChanged = true;
        wake?.();
      } else {
        hear(change.namespace, change);
      }
    });
    const unhearStatus = this.folder?.onStatus(() => {
      statusChanged = true;
      wake?.();
    });
    const stop = () => wake?.();
    signal.addEventListener('abort', stop);
    try {
      yield { bricks: [], dagboards: [], listening: true };
      while (!signal.aborted) {
        if (heard.size === 0 && heardDagboards.size === 0 && !sourcesChanged && !widgetsChanged && !statusChanged) {
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
          wake = undefined;
          continue;
        }
        const changes: StorageChanges = {
          bricks: [...heard], dagboards: [...heardDagboards], ...(sourcesChanged ? { sources: true as const } : {}),
          ...(widgetsChanged ? { widgets: true as const } : {}), ...(statusChanged ? { status: true as const } : {}),
        };
        heard.clear();
        heardDagboards.clear();
        sourcesChanged = false;
        widgetsChanged = false;
        statusChanged = false;
        yield changes;
      }
    } finally {
      unhear();
      unhearSources?.();
      unhearStatus?.();
      signal.removeEventListener('abort', stop);
    }
  }

  /** Where the workspace is kept: the driver's status, which never rejects, with the folder's handle. */
  async status(): Promise<StorageStatus> {
    const status = await this.store.status();
    if (status.location !== 'folder' || this.folder === undefined) {
      return status;
    }
    const handle = await this.folder.chosen().catch(() => undefined);
    return { ...status, ...(handle !== undefined && { handle }) };
  }

  /**
   * Keeps the workspace in the request's folder too, and syncs it at once, as FolderDriver.use
   * does, with its refusals. FAILED_PRECONDITION where the workspace can't be kept in a folder.
   */
  async useFolder(request: UseFolderRequest): Promise<StorageStatus> {
    const folder = this.folderDriver();
    if (!isFolder(request?.folder)) {
      throw new RpcError(Code.INVALID_ARGUMENT, 'UseFolder takes the handle of the folder to keep the workspace in');
    }
    const source = await this.sources?.folder(request.folder);
    if (source !== undefined) {
      throw sourceThere(request.folder.name, source);
    }
    await folder.use(request.folder, { history: request.history !== false });
    return this.status();
  }

  /** Keeps the workspace in the browser only, from now on: the folder keeps its files. */
  async useBrowser(): Promise<StorageStatus> {
    await this.folder?.useBrowser();
    return this.status();
  }

  /**
   * Syncs the folder now, when there's one the app may write, and rejects as the sync fails. With
   * `upgrade`, upgrades a folder in format 1's layout first, as the status asks, with `confirm`,
   * does what the status's review says the sync would delete and replace, with `keep`, writes this
   * browser's versions of those to the folder instead, and with `undo`, brings
   * back what the last sync the user confirmed deleted and replaced, as the status's undo says.
   */
  async sync(request?: SyncFolderRequest): Promise<StorageStatus> {
    await this.folder?.sync({
      upgrade: request?.upgrade === true, confirm: request?.confirm === true, keep: request?.keep === true, undo: request?.undo === true,
    });
    return this.status();
  }

  /**
   * Starts or stops keeping the git history of the folder on the device that the workspace is kept
   * in, as FolderDriver.keepHistory does, with its refusals.
   */
  async folderHistory(request: FolderHistoryRequest): Promise<StorageStatus> {
    const folder = this.folderDriver();
    if (typeof request?.history !== 'boolean') {
      throw new RpcError(Code.INVALID_ARGUMENT, 'FolderHistory takes history, true or false');
    }
    await folder.keepHistory(request.history);
    return this.status();
  }

  /**
   * Where the dagboard lives, for its link: in the browser alone, in a folder, in a folder
   * that's a git repo's working tree, or in a folder in a cloud drive, which syncs first,
   * so the check reads it as saved. A folder the app may not read is a folder whose access the
   * user can give again. A dagboard in a source the user added, by the request's bucket, lives
   * where the source is, as the source says.
   */
  async share(request: ShareRequest): Promise<ShareCheck> {
    const dagboard = request?.dagboard;
    if (typeof dagboard !== 'string' || dagboard === '') {
      throw new RpcError(Code.INVALID_ARGUMENT, "Share takes the dagboard's title");
    }
    const bucket = request.bucket;
    if (bucket !== undefined && (typeof bucket !== 'string' || bucket === '')) {
      throw new RpcError(Code.INVALID_ARGUMENT, "Share's bucket is the dagboard's bucket, or none for the workspace's");
    }
    // The workspace's own buckets start with `_`, as no source's namespace can
    if (bucket !== undefined && bucket !== BROWSER_NAMESPACE && !bucket.startsWith('_')) {
      if (this.sources?.share === undefined) {
        throw new RpcError(Code.NOT_FOUND, `No source is called ${bucket}`);
      }
      return this.sources.share(bucket, dagboard);
    }
    const status = await this.store.status();
    if (status.location !== 'folder' || this.folder === undefined) {
      return { where: 'browser' };
    }
    const repo = status.repo === undefined ? undefined : await this.folder.chosenRepo();
    if (repo !== undefined) {
      const read = status.access === 'granted'
        ? await this.folder.read(async (folder) => ({
          saved: (await findFile(folder, dgbPath(dagboard))) !== undefined, commit: folder instanceof RepoFolder ? folder.head : undefined,
        }))
        : undefined;
      const access = read === undefined && status.access === 'granted' ? 'prompt' : status.access;
      return { where: 'repo', repo, access, ...(read !== undefined && { saved: read.saved }), ...(read?.commit !== undefined && { commit: read.commit }) };
    }
    const drive = status.drive === undefined ? undefined : await this.folder.chosenDrive();
    if (drive !== undefined) {
      const saved = status.access === 'granted'
        ? await this.folder.read(async (folder) => (await findFile(folder, dgbPath(dagboard))) !== undefined)
        : undefined;
      const access = saved === undefined && status.access === 'granted' ? 'prompt' : status.access;
      return { where: 'drive', drive: drive.drive, id: drive.id, folder: status.folder, access, ...(saved !== undefined && { saved }) };
    }
    const checked = status.access === 'granted' ? await this.folder.read((folder) => checkShare(folder, dagboard)) : undefined;
    return checked ?? { where: 'folder', folder: status.folder, access: status.access };
  }

  /** Holds the token the window has for the drive, or forgets the drive's, and a folder in it syncs at once with a new one. */
  driveToken(request: DriveTokenRequest): void {
    const drives = this.driveList();
    const drive = driveOf(request, drives);
    if (request.token !== undefined && (typeof request.token !== 'string' || request.token === '')) {
      throw new RpcError(Code.INVALID_ARGUMENT, 'DriveToken takes the access token, or none');
    }
    drives.setToken(drive, request.token);
  }

  /** The folders in the app's own folder in the drive, by name: Google Drive's "dagboard.ai", made the first time, or the app folder. */
  async driveFolders(request: DriveFoldersRequest): Promise<DriveFolders> {
    const drive = driveOf(request, this.driveList());
    const api = this.driveList().api(drive);
    const items = await api.children(await api.appFolder());
    const folders = items.filter((item) => item.kind === 'folder').map(({ id, name }) => ({ drive, id, name }));
    return { folders: folders.sort((a, b) => a.name.localeCompare(b.name)) };
  }

  /**
   * Keeps the workspace in a folder in the drive too, as useFolder does in one on the device: the
   * folder there with the request's id, or a new one in the app's own folder with its name, or the
   * one of that name there already.
   */
  async useDrive(request: UseDriveRequest): Promise<StorageStatus> {
    const folder = this.folderDriver();
    const drive = driveOf(request, this.driveList());
    const api = this.driveList().api(drive);
    let item: DriveItem;
    if ('id' in request && typeof request.id === 'string' && request.id !== '') {
      item = await api.item(request.id);
    } else if ('name' in request && typeof request.name === 'string' && isName(request.name.trim())) {
      // The one of that name there already, as the drive compares names, since Google Drive would make a second
      const name = request.name.trim();
      const parent = await api.appFolder();
      const key = (of: string) => (CASELESS[drive] ? of.toLowerCase() : of);
      const there = (await api.children(parent)).filter((child) => child.kind === 'folder' && key(child.name) === key(name));
      item = there.sort((a, b) => b.modified - a.modified)[0] ?? (await api.makeFolder(parent, name));
    } else {
      throw new RpcError(Code.INVALID_ARGUMENT, 'UseDrive takes the id of a folder in the drive, or the name of a new one, without a slash');
    }
    if (item.kind !== 'folder') {
      throw new RpcError(Code.FAILED_PRECONDITION, `${JSON.stringify(item.name)} isn't a folder`);
    }
    const source = await this.sources?.drive({ drive, id: item.id });
    if (source !== undefined) {
      throw sourceThere(item.name, source);
    }
    await folder.useDrive({ drive, id: item.id, name: item.name });
    return this.status();
  }

  /**
   * Holds the user's token for the git host, or forgets the host's, and a repo there syncs at once
   * with a new one. With a path, it's a private source's own token instead, for that repo alone on
   * GitHub or GitLab, which leaves the host's token and the syncs as they are.
   */
  repoToken(request: RepoTokenRequest): void {
    const host = hostOf(request, this.repoList());
    if (request.token !== undefined && (typeof request.token !== 'string' || request.token === '')) {
      throw new RpcError(Code.INVALID_ARGUMENT, 'RepoToken takes the token, or none');
    }
    if (request.path === undefined) {
      this.repoList().setToken(host, request.token);
      return;
    }
    const repo = typeof request.path === 'string' ? hostedRepo(`https://${host}/${request.path}`) : undefined;
    if (repo === undefined || repo.host !== host) {
      throw new RpcError(Code.INVALID_ARGUMENT, "RepoToken takes a source's repo as its path on GitHub or GitLab, <owner>/<name>");
    }
    this.repoList().setSourceToken(repo, request.token);
  }

  /**
   * Keeps the workspace in a branch of a repo on the git host too, as useFolder does in a folder on
   * the device: the request's branch, or the repo's default branch. NOT_FOUND for a repo the token
   * can't see, or a branch that isn't there, and PERMISSION_DENIED for a repo it can't write.
   */
  async useRepo(request: UseRepoRequest): Promise<StorageStatus> {
    const folder = this.folderDriver();
    const repos = this.repoList();
    const host = hostOf(request, repos);
    const server = isGitServer(host);
    const trimmed = typeof request.path === 'string' ? request.path.trim().replace(/^\/+|\/+$/g, '') : '';
    // A git server's repo is its URL's path, `.git` and all, and GitLab's projects may be in groups within groups
    const path = server ? trimmed : trimmed.replace(/\.git$/, '');
    const rule = host === 'github.com' ? /^[\w.-]+\/[\w.-]+$/ : host === 'gitlab.com' ? /^[\w.-]+(\/[\w.-]+)+$/ : /^[\w.~-]+(\/[\w.~-]+)*$/;
    if (!rule.test(path) || path.split('/').some((part) => part === '.' || part === '..')) {
      throw new RpcError(Code.INVALID_ARGUMENT, server ? "UseRepo takes the path of the repo's URL on the server" : host === 'gitlab.com' ? 'UseRepo takes the project as <group>/<name>' : 'UseRepo takes the repo as <owner>/<name>');
    }
    if (request.branch !== undefined && (typeof request.branch !== 'string' || request.branch.trim() === '')) {
      throw new RpcError(Code.INVALID_ARGUMENT, 'UseRepo takes a branch, or none for the default branch');
    }
    // A git server on the device may ask for no token
    if (!server && !repos.signedIn(host)) {
      throw new RpcError(Code.PERMISSION_DENIED, `Give your ${host} token to keep the workspace in a repo there`);
    }
    // The user names the server here, which its client may call from now on
    if (server) {
      repos.name(host);
    }
    const branch = request.branch?.trim() || (await repos.api(host).defaultBranch({ path }));
    await folder.useRepo({ host, path, branch });
    return this.status();
  }

  private repoList(): Repos {
    if (this.repos === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, "This app can't keep the workspace in a repo");
    }
    return this.repos;
  }

  private driveList(): Drives {
    if (this.drives === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, "This app can't keep the workspace in a cloud drive");
    }
    return this.drives;
  }

  private folderDriver(): FolderDriver {
    if (this.folder === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, "This browser keeps the workspace in the browser only, and can't keep it in a folder");
    }
    return this.folder;
  }
}

// A folder's handle, as the window's picker gives it, once postMessage has copied it
const isFolder = (value: unknown): value is FolderHandle =>
  typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'directory'
  && typeof (value as { getDirectoryHandle?: unknown }).getDirectoryHandle === 'function';

// The request's drive, which `drives` must reach: the account only where the build offers accounts
function driveOf(request: { drive?: unknown } | undefined, drives: Drives): StorageDrive {
  const drive = request?.drive;
  if (!STORAGE_DRIVES.includes(drive as StorageDrive)) {
    throw new RpcError(Code.INVALID_ARGUMENT, `The app knows no cloud drive ${JSON.stringify(drive)}`);
  }
  if (!drives.has(drive as StorageDrive)) {
    throw new RpcError(Code.FAILED_PRECONDITION, `This app can't keep the workspace in ${DRIVE_NAMES[drive as StorageDrive]}`);
  }
  return drive as StorageDrive;
}

// The request's git host, which `repos` must reach: GitHub, GitLab or a git server by its URL's origin
function hostOf(request: { host?: unknown } | undefined, repos: Repos): RepoHost {
  const host = request?.host;
  if (host !== 'github.com' && host !== 'gitlab.com' && !isGitServer(host)) {
    throw new RpcError(Code.INVALID_ARGUMENT, `The app knows no git host ${JSON.stringify(host)}`);
  }
  repos.api(host);
  return host;
}

// A folder's name, as the drives and the folder's handles take one
const isName = (name: string): boolean => name !== '' && name !== '.' && name !== '..' && !/[/\\]/.test(name);

// The refusal of a folder that a source syncs already
const sourceThere = (name: string, source: string): RpcError =>
  new RpcError(Code.INVALID_ARGUMENT, `${name} is the source ${source} already, so the workspace can't be kept there too: remove the source first`);
