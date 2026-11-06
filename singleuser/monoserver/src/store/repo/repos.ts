// The repos on git hosts as the monoserver reaches them: the user's own token for each
// host, which the window gives it, in memory only, and each host's API over it, GitHub's, GitLab's
// or, for a git server the user names by its URL, git's smart HTTP protocol, which opens a
// branch as a folder for the folder's driver to sync. It keeps, for this tab, the head each sync of
// a branch read or committed, so the next one reads the ref alone while the branch hasn't moved,
// and the bytes of the small files it read, by their blobs, so a sync that compares a file by
// content while its blob is unchanged reads nothing. It calls only the git servers the user named:
// the one the user keeps the workspace in, as UseRepo names it or the folder's driver opens it, and
// those of the sources the user adds from a server (sources/git.ts). A private source on GitHub or
// GitLab may have a token of its own too, for its repo alone, which its reads send ahead of
// the host's and which no sync or push of the workspace sends.

import { Code, RpcError } from '@microquant/contracts/rpc';
import type { HostedRepo } from '@microquant/contracts/bundles';
import { isGitServer, type GitServer, type RepoHost, type StorageRepo } from '@microquant/contracts/storage';
import type { Fetch } from '../../bundles/git-hosts.ts';
import { blobSha } from '../../bundles/git-push.ts';
import type { DriveSession, Fetch as ServerFetch } from '../drive/api.ts';
import { GitHubRepos, type RepoApi, type RepoCommit, type RepoHead } from './api.ts';
import { GitLabRepos } from './gitlab.ts';
import { repoFolder, type RepoFolder, type RepoFolderOptions } from './folder.ts';
import { GitServerRepos } from './server.ts';

export interface ReposOptions {
  /** Default: the global fetch. */
  fetch?: Fetch;
  /** Where GitHub's API answers. Default: api.github.com. */
  github?: string;
  /** Where GitLab's API answers. Default: gitlab.com/api/v4. */
  gitlab?: string;
  /** How the git servers the user names by their URLs are called. Default: the global fetch. */
  serverFetch?: ServerFetch;
  /** The clock a git server's commits are made on, in ms. Default: Date.now. */
  now?: () => number;
  /** The largest file a repo takes. Default: REPO_FILE_LIMIT. */
  fileLimit?: number;
}

// The files whose bytes are kept, and how many bytes in all
const KEPT_FILE = 1024 * 1024;
const KEPT_BYTES = 16 * 1024 * 1024;

export class Repos {
  private readonly tokens = new Map<RepoHost, string>();
  // The private sources' own tokens, by their repos (sourceKey)
  private readonly sourceTokens = new Map<string, string>();
  // The git servers that refused a call without a token
  private readonly asking = new Set<RepoHost>();
  // The git servers the user named, which alone are called, and each one's client
  private readonly named = new Set<GitServer>();
  private readonly servers = new Map<GitServer, GitServerRepos>();
  private readonly apis = new Map<RepoHost, RepoApi>();
  private readonly serverFetch?: ServerFetch;
  private readonly now?: () => number;
  private readonly listeners = new Set<(host: RepoHost) => void>();
  private readonly heads = new Map<string, RepoHead>();
  private readonly kept = new Map<string, Uint8Array>();
  private keptBytes = 0;
  private readonly fileLimit?: number;

  constructor({ fetch, github, gitlab, serverFetch, now, fileLimit }: ReposOptions = {}) {
    this.fileLimit = fileLimit;
    this.serverFetch = serverFetch;
    this.now = now;
    this.apis.set('github.com', new KeepingBlobs(new GitHubRepos(this.session('github.com'), { fetch, root: github }), this));
    this.apis.set('gitlab.com', new KeepingBlobs(new GitLabRepos(this.session('gitlab.com'), { fetch, root: gitlab }), this));
  }

  /** The host's API, over the token the window gave. FAILED_PRECONDITION for a host the app can't keep the workspace on yet. */
  api(host: RepoHost): RepoApi {
    const api = this.lookup(host);
    if (api === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, `This app can't keep the workspace in a repo on ${host} yet`);
    }
    return api;
  }

  /**
   * Lets the git server be called, since the user named it: its client calls no other.
   * GitHub and GitLab need none, since the app names their APIs itself.
   */
  name(server: GitServer): void {
    this.named.add(server);
  }

  /** The git server's client, with the token the window gave for it, which calls it only once the user named it (name()). */
  server(host: GitServer): GitServerRepos {
    this.lookup(host);
    return this.servers.get(host)!;
  }

  /**
   * The branch, as a folder's handle that reads it afresh, or undefined on a host the app can't keep
   * the workspace on. A branch on a git server is the one the user keeps the workspace in, so the
   * server is named.
   */
  open(repo: StorageRepo, options: Omit<RepoFolderOptions, 'last' | 'seen' | 'fileLimit'>): RepoFolder | undefined {
    if (isGitServer(repo.host)) {
      this.name(repo.host);
    }
    const api = this.lookup(repo.host);
    const key = keyOf(repo);
    return api && repoFolder(api, this.session(repo.host), repo, {
      ...options, last: this.heads.get(key), seen: (head) => this.heads.set(key, head), ...(this.fileLimit !== undefined && { fileLimit: this.fileLimit }),
    });
  }

  /** The token the monoserver holds for the host, which git sources read private repos with too, or undefined. */
  token(host: RepoHost): string | undefined {
    return this.tokens.get(host);
  }

  /**
   * The token a git source on GitHub or GitLab reads and pushes its repo with: the repo's own, which
   * the window gave for that source alone, or else the host's, or undefined.
   */
  sourceToken(repo: HostedRepo): string | undefined {
    return this.sourceTokens.get(sourceKey(repo)) ?? this.tokens.get(repo.host);
  }

  /** Holds `token` for the reads of a private source's repo alone, or forgets it with undefined: no sync calls with it. */
  setSourceToken(repo: HostedRepo, token: string | undefined): void {
    if (token === undefined) {
      this.sourceTokens.delete(sourceKey(repo));
    } else {
      this.sourceTokens.set(sourceKey(repo), token);
    }
  }

  /** Whether the monoserver holds a token for the host that it didn't refuse. */
  signedIn(host: RepoHost): boolean {
    return this.tokens.has(host);
  }

  /** Holds `token` for the host, or forgets the host's with undefined, and tells the listeners. */
  setToken(host: RepoHost, token: string | undefined): void {
    if (token === undefined) {
      this.tokens.delete(host);
    } else {
      this.tokens.set(host, token);
    }
    this.listeners.forEach((listener) => listener(host));
  }

  /** Calls `listener` as a host's token is given, forgotten or refused. Returns the unsubscribe. */
  onChange(listener: (host: RepoHost) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** A blob's bytes this tab read before, if it kept them. */
  keptBlob(sha: string): Uint8Array | undefined {
    return this.kept.get(sha);
  }

  /** Keeps a small blob's bytes, forgetting the oldest kept past the limit. */
  keepBlob(sha: string, bytes: Uint8Array): void {
    if (bytes.length > KEPT_FILE || this.kept.has(sha)) {
      return;
    }
    this.kept.set(sha, bytes);
    this.keptBytes += bytes.length;
    for (const [old, was] of this.kept) {
      if (this.keptBytes <= KEPT_BYTES) {
        break;
      }
      this.kept.delete(old);
      this.keptBytes -= was.length;
    }
  }

  // GitHub's or GitLab's API, or a git server's, made the first time it's needed
  private lookup(host: RepoHost): RepoApi | undefined {
    let api = this.apis.get(host);
    if (api === undefined && isGitServer(host)) {
      const server = new GitServerRepos(host, this.session(host), {
        named: (named) => this.named.has(named),
        ...(this.serverFetch !== undefined && { fetch: this.serverFetch }), ...(this.now !== undefined && { now: this.now }),
      });
      api = new KeepingBlobs(server, this);
      this.apis.set(host, api);
      this.servers.set(host, server);
    }
    return api;
  }

  // A git server may ask for no token, as one on the device may: its session gives '' for none,
  // until the server asks for one
  private session(host: RepoHost): DriveSession {
    const server = isGitServer(host);
    return {
      token: () => this.tokens.get(host) ?? (server && !this.asking.has(host) ? '' : undefined),
      refused: (token) => {
        if (token === '') {
          this.asking.add(host);
          this.listeners.forEach((listener) => listener(host));
        } else if (this.tokens.get(host) === token) {
          this.setToken(host, undefined);
        }
      },
    };
  }
}

const keyOf = ({ host, path, branch }: StorageRepo): string => `${host}/${path}#${branch}`;
// GitHub's and GitLab's repo names don't tell case apart
const sourceKey = ({ host, path }: HostedRepo): string => `${host}/${path.toLowerCase()}`;

// A host's API whose blobs this tab keeps, by their SHA-1s, which name their bytes
class KeepingBlobs implements RepoApi {
  private readonly api: RepoApi;
  private readonly repos: Repos;

  constructor(api: RepoApi, repos: Repos) {
    this.api = api;
    this.repos = repos;
  }

  get host(): RepoHost {
    return this.api.host;
  }

  defaultBranch(repo: Pick<StorageRepo, 'path'>): Promise<string> {
    return this.api.defaultBranch(repo);
  }

  ref(repo: StorageRepo): Promise<string | undefined> {
    return this.api.ref(repo);
  }

  head(repo: StorageRepo, commit: string): Promise<RepoHead> {
    return this.api.head(repo, commit);
  }

  async blob(repo: StorageRepo, sha: string): Promise<Uint8Array> {
    const kept = this.repos.keptBlob(sha);
    if (kept !== undefined) {
      return kept;
    }
    const bytes = await this.api.blob(repo, sha);
    this.repos.keepBlob(sha, bytes);
    return bytes;
  }

  // The files a commit wrote are kept too, since the next sync may compare them by content
  async commit(...args: Parameters<RepoApi['commit']>): Promise<RepoCommit> {
    const commit = await this.api.commit(...args);
    for (const bytes of args[2].values()) {
      if (bytes !== null && bytes.length <= KEPT_FILE) {
        this.repos.keepBlob(await blobSha(bytes), bytes);
      }
    }
    return commit;
  }
}
