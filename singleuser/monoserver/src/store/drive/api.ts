// A cloud drive's API, as the drive's folder handles use it (folder.ts): the folder
// the app's own files go in, an item and the items in a folder, a file's bytes, writing a file,
// making a folder and moving an item to the drive's bin. Each drive's is its REST API, called from
// the browser with the user's own sign-in, and no server of ours (item 2): Google Drive's
// with the `drive.file` scope (google.ts), Microsoft Graph's for OneDrive's app folder
// (onedrive.ts), and Dropbox's for its app folder (dropbox.ts). The window keeps the sign-in, as
// it keeps the AI key (item 6), and the monoserver holds only the access token, in memory.
//
// A drive that can't be reached, that refused the token or takes no more requests for now fails
// with a DriveError, which stops a sync rather than skip a file, so the next sync tries again. An
// item that isn't there fails with NOT_FOUND, and one the drive won't give or take with the code
// of the drive's answer, so a sync skips it.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { DRIVE_NAMES, type StorageDrive } from '@microquant/contracts/storage';
import { messageOf } from '../../errors.ts';

/** Calls a URL, as the global fetch does. */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** The name of the folder the app's own files go in, which the user sees in their drive. */
export const APP_FOLDER = 'dagboard.ai';

/** A file or folder in a drive. */
export interface DriveItem {
  id: string;
  name: string;
  kind: 'file' | 'folder';
  /** When it last changed, in ms, as the drive says, or 0 where it doesn't say, as for Dropbox's folders. */
  modified: number;
  /** A file's size in bytes, and 0 for a folder. */
  size: number;
  /** Dropbox's: the item's path in lower case, which its API writes by, and '' for its app folder. */
  path?: string;
  /** Whether the drive gives the file's bytes: not for Google's own documents, nor OneNote's notebooks. */
  readable: boolean;
  /**
   * Whether the user may only read it, as the drive says: a folder shared with them to view or
   * comment on, in Google Drive, or a shared folder they may only view, in Dropbox.
   */
  readOnly?: true;
  /**
   * Whether it may be someone else's, as the drive says: Google Drive's for an item the user
   * doesn't own, and Dropbox's for one in a shared folder, whose owner its API doesn't give.
   */
  shared?: true;
}

/** The user's sign-in to a drive, as the monoserver holds it: the access token the window gave it, in memory only. */
export interface DriveSession {
  /** The access token, or undefined while the user isn't signed in, or once the drive refused it. */
  token(): string | undefined;
  /** Hears that the drive refused `token`, which the window then replaces. */
  refused(token: string): void;
}

/** A drive's API. Each call rejects as the module's header says. */
export interface DriveApi {
  readonly provider: StorageDrive;
  /** The folder the app's own files go in: Google Drive's "dagboard.ai" in My Drive, made the first time, or OneDrive's or Dropbox's app folder. */
  appFolder(): Promise<DriveItem>;
  /** The item with this id. NOT_FOUND when it isn't there, or is in the drive's bin. */
  item(id: string): Promise<DriveItem>;
  /** The items in `folder`, but those in the bin. */
  children(folder: DriveItem): Promise<DriveItem[]>;
  /** A file's bytes. */
  read(file: DriveItem): Promise<Uint8Array>;
  /** Writes `bytes` over `file`, or to a new file named `name` in `folder`, and answers with the file as written. */
  write(folder: DriveItem, name: string, bytes: Uint8Array, file?: DriveItem): Promise<DriveItem>;
  /** Makes a folder named `name` in `folder`, or answers with the one there. */
  makeFolder(folder: DriveItem, name: string): Promise<DriveItem>;
  /** Moves an item, and what it holds, to the drive's bin, where the user can restore it. */
  remove(item: DriveItem): Promise<void>;
}

/** A drive that can't be reached, that refused the token or takes no more requests for now: it stops a sync, which the next one tries again. */
export class DriveError extends RpcError {
  name = 'DriveError';
}

/** What a drive's error answer says: its reason, as a code or summary, and its message. */
export interface DriveFailure {
  reason?: string;
  message?: string;
}

/**
 * What each drive's API shares: its calls, with the session's token, and their failures, as
 * RpcErrors. `explain` reads a drive's error answer, and `classify` gives the error a drive's own
 * reasons stand for, where they say more than the status does.
 */
export class DriveClient {
  readonly provider: StorageDrive;
  private readonly session: DriveSession;
  private readonly fetch: Fetch;
  private readonly explain: (body: unknown) => DriveFailure;
  private readonly classify: (status: number, failure: DriveFailure, what: string) => RpcError | undefined;

  constructor(
    provider: StorageDrive, session: DriveSession, fetch: Fetch, explain: (body: unknown) => DriveFailure,
    classify: (status: number, failure: DriveFailure, what: string) => RpcError | undefined = () => undefined,
  ) {
    this.provider = provider;
    this.session = session;
    this.fetch = fetch;
    this.explain = explain;
    this.classify = classify;
  }

  /** The drive's name, as the app shows it in a sentence. */
  get name(): string {
    return DRIVE_NAMES[this.provider];
  }

  /** The drive's name, as a sentence starts with it. */
  get title(): string {
    return this.name.charAt(0).toUpperCase() + this.name.slice(1);
  }

  /** Calls `url` with the session's token, and answers with an ok answer, or rejects with what a failed one stands for, about `what`. */
  async call(url: string, init: RequestInit, what: string): Promise<Response> {
    const token = this.session.token();
    if (token === undefined) {
      throw this.signIn();
    }
    return this.send(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` } }, what, token);
  }

  /** Calls `url` with the session's token, as `call` does, and reads the answer's JSON. */
  async json<T>(url: string, init: RequestInit, what: string): Promise<T> {
    const response = await this.call(url, init, what);
    try {
      return (await response.json()) as T;
    } catch (err) {
      throw new DriveError(Code.UNAVAILABLE, `${this.title} answered what the app can't read for ${what}: ${messageOf(err)}`);
    }
  }

  /** Calls a URL that the drive made for one upload, which carries its own authorization, without the token. */
  bare(url: string, init: RequestInit, what: string): Promise<Response> {
    return this.send(url, init, what);
  }

  /** The error that asks the user to sign in again. */
  signIn(): DriveError {
    return new DriveError(Code.UNAUTHENTICATED, `Sign in to ${this.name} again to sync`);
  }

  private async send(url: string, init: RequestInit, what: string, token?: string): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetch(url, init);
    } catch (err) {
      throw new DriveError(Code.UNAVAILABLE, `The app couldn't reach ${this.name}: ${messageOf(err)}`);
    }
    if (response.ok) {
      return response;
    }
    const failure = this.explain(await response.text().then(parse, () => undefined));
    if (response.status === 401) {
      if (token !== undefined) {
        this.session.refused(token);
      }
      throw this.signIn();
    }
    throw this.classify(response.status, failure, what) ?? this.failed(response, failure, what);
  }

  private failed(response: Response, { message }: DriveFailure, what: string): RpcError {
    const said = message ? `: ${message}` : '';
    switch (response.status) {
      case 404:
      case 410:
        return new RpcError(Code.NOT_FOUND, `${what} isn't in ${this.name}`);
      case 403:
        return new RpcError(Code.PERMISSION_DENIED, `${this.title} doesn't let the app use ${what}${said}`);
      case 409:
        return new RpcError(Code.ALREADY_EXISTS, `${this.title} has another item where ${what} goes${said}`);
      case 429: {
        const after = Number(response.headers.get('Retry-After'));
        const when = Number.isFinite(after) && after > 0 ? ` It takes more in ${Math.ceil(after)} seconds.` : '';
        return new DriveError(Code.RESOURCE_EXHAUSTED, `${this.title} takes no more requests from the app for now.${when}`);
      }
      case 507:
        return this.full();
    }
    if (response.status >= 500) {
      return new DriveError(Code.UNAVAILABLE, `${this.title} answered ${response.status} ${response.statusText} for ${what}`.trimEnd());
    }
    return new RpcError(Code.FAILED_PRECONDITION, `${this.title} refused ${what} with ${response.status}${said}`);
  }

  /** The error of a drive that's full. */
  full(): DriveError {
    return new DriveError(Code.RESOURCE_EXHAUSTED, `${this.name.startsWith('your ') ? this.title : `Your ${this.name}`} is full: make space in it to sync`);
  }
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};
