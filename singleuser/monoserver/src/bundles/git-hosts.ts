// Reading a repo on GitHub or GitLab from the browser (item 3), through the hosts'
// own REST APIs, which answer any origin's CORS requests, with no proxy: the ref, or the
// default branch, resolved to a commit, the files of the tree at that commit, with their folders
// and the SHA-1s git names them by, which the workspace's git objects keep, and each file's
// bytes at that commit. Public repos with no token, and a private repo the user adds as a
// source with their own token for its host, whose files GitHub then gives through its API,
// since raw.githubusercontent.com takes no token from the browser.
//
// GitHub takes 2 API requests, or 3 for the default branch: the commit, as its sha alone, and the
// tree, recursive, with each file's size. Files come from raw.githubusercontent.com, which counts
// no API request. GitLab takes as many again, and a request per 100 files of the tree, and its
// files come from its API too. An update's commit messages take one more, a comparison. Without
// an account, GitHub allows 60 API requests an hour per IP address, and GitLab 500 a minute.
//
// A library's versions take 3 more: the repo, for its default branch, that branch's
// commit, and the newest 100 tags, each with its commit.

import { EMPTY_REPO, GIT_HOSTS_ERROR_DOMAIN, type HostedRepo } from '@microquant/contracts/bundles';
import { Code, RpcError } from '@microquant/contracts/rpc';

/** Reads a URL, or sends a request to it, as the global fetch does. */
export type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<Response>;

/** Where each host's API answers. */
export interface HostRoots {
  githubApi: string;
  githubRaw: string;
  gitlabApi: string;
}

/** The hosts' own. */
export const HOST_ROOTS: HostRoots = {
  githubApi: 'https://api.github.com',
  githubRaw: 'https://raw.githubusercontent.com',
  gitlabApi: 'https://gitlab.com/api/v4',
};

export interface GitHostsOptions {
  /** Default: the global fetch. */
  fetch?: Fetch;
  /** Default: HOST_ROOTS. */
  roots?: HostRoots;
}

/** A file of a repo's tree, with its size, its blob's SHA-1 and git's mode where the host says, and whether it's a symbolic link. */
export interface TreeFile {
  path: string;
  size?: number;
  sha?: string;
  mode?: string;
  link?: true;
}

/** An entry of a repo's tree that isn't a file: a folder, or a submodule's commit, with its SHA-1 and git's mode. */
export interface TreeEntry {
  path: string;
  type: 'tree' | 'commit';
  mode: string;
  sha: string;
}

// A symbolic link's mode in git's trees
const LINK_MODE = '120000';

/** A repo's tree at one commit. */
export interface GitTree {
  /** The branch, tag or commit asked for, or the default branch's name. */
  ref: string;
  /** The commit it resolved to, its full sha. */
  commit: string;
  files: TreeFile[];
  /** Its folders and submodules, with their SHA-1s, where the host lists them. */
  entries: TreeEntry[];
  /** The SHA-1 of the commit's tree, where the host says. */
  tree?: string;
  /** A file's bytes at that commit, or undefined when it has more than `limit`. Rejects as the host's answers do. */
  read(path: string, limit?: number): Promise<Uint8Array | undefined>;
  /**
   * The messages of the commits from `base` to this one, oldest first, as the host compares them,
   * in one API request. NOT_FOUND when the host no longer has `base`.
   */
  commitsSince(base: string): Promise<string[]>;
}

/**
 * The repo's tree at `ref`, or its default branch, read with `token`, the user's for the host, for
 * a private repo. Rejects with NOT_FOUND for a repo that isn't there or is private, or that the
 * token can't see, or a ref it hasn't; FAILED_PRECONDITION, with EMPTY_REPO, for a repo with no
 * commit yet; UNAUTHENTICATED for a token the host refuses;
 * RESOURCE_EXHAUSTED once the host's limit of requests is used up, or for a tree too large for the
 * host to list; and UNAVAILABLE when the host can't be reached or fails.
 */
export function readTree(
  repo: HostedRepo, ref: string | undefined, { fetch = (url, init) => globalThis.fetch(url, init), roots = HOST_ROOTS }: GitHostsOptions = {}, token?: string,
): Promise<GitTree> {
  const host = new Host(repo, fetch, token);
  return repo.host === 'github.com' ? github(host, ref, roots) : gitlab(host, ref, roots);
}

/**
 * Whether the host has a public repo `repo`, asked with no token: false for one that isn't there or
 * is private. Rejects as readTree() does for anything else.
 */
export async function isPublicRepo(
  repo: HostedRepo, { fetch = (url, init) => globalThis.fetch(url, init), roots = HOST_ROOTS }: GitHostsOptions = {},
): Promise<boolean> {
  const host = new Host(repo, fetch);
  const api = repo.host === 'github.com' ? `${roots.githubApi}/repos/${host.repo.path}` : `${roots.gitlabApi}/projects/${encodeURIComponent(host.repo.path)}`;
  try {
    await host.json(api, host.missingRepo);
    return true;
  } catch (error) {
    if (error instanceof RpcError && error.code === Code.NOT_FOUND) {
      return false;
    }
    throw error;
  }
}

/** GitLab's Developer role, the least that may push to a branch that isn't protected, which decides where a branch doesn't say. */
const GITLAB_DEVELOPER = 30;

/**
 * Whether the user may push to the branch `ref` of `repo` with `token`, their token for its host:
 * on GitHub, where the repo's `permissions.push` says so, and on GitLab, where the branch's
 * `can_push` says so, which a protected branch, as GitLab makes a project's default branch, says for
 * Maintainers alone; where a branch doesn't say, where the project's or its group's access level is
 * Developer or above. False without a token, for a token the host
 * refuses or that can't read the repo, and for a ref that isn't a branch, such as a tag or a commit.
 * Rejects with RESOURCE_EXHAUSTED once the host's limit of requests is used up, and UNAVAILABLE
 * when the host can't be reached or fails.
 */
export async function mayPush(
  repo: HostedRepo, ref: string, { fetch = (url, init) => globalThis.fetch(url, init), roots = HOST_ROOTS }: GitHostsOptions = {}, token?: string,
): Promise<boolean> {
  if (token === undefined) {
    return false;
  }
  const host = new Host(repo, fetch, token);
  try {
    if (repo.host === 'github.com') {
      const api = `${roots.githubApi}/repos/${host.repo.path}`;
      const { permissions } = await host.json<{ permissions?: { push?: boolean } }>(api, host.missingRepo);
      return permissions?.push === true && (await host.has(`${api}/branches/${pathOf(ref)}`));
    }
    const api = `${roots.gitlabApi}/projects/${encodeURIComponent(host.repo.path)}`;
    type Access = { access_level?: number } | null;
    const { permissions } = await host.json<{ permissions?: { project_access?: Access; group_access?: Access } }>(api, host.missingRepo);
    const level = Math.max(permissions?.project_access?.access_level ?? 0, permissions?.group_access?.access_level ?? 0);
    if (level < GITLAB_DEVELOPER) {
      return false;
    }
    const branch = await host.json<{ can_push?: unknown }>(`${api}/repository/branches/${encodeURIComponent(ref)}`, () => new RpcError(Code.NOT_FOUND, ref));
    return typeof branch.can_push === 'boolean' ? branch.can_push : true;
  } catch (error) {
    if (error instanceof RpcError && (error.code === Code.NOT_FOUND || error.code === Code.UNAUTHENTICATED || error.code === Code.PERMISSION_DENIED)) {
      return false;
    }
    throw error;
  }
}

/** A repo's tags, each with its commit, as its host lists them, and its default branch's head. */
interface RepoVersions {
  tags: { name: string; commit: string }[];
  head: { branch: string; commit: string };
}

/**
 * The repo's newest 100 tags, as its host lists them, and its default branch's head, with `token`
 * for a private repo. Rejects as readTree() does.
 */
export async function readVersions(
  repo: HostedRepo, { fetch = (url, init) => globalThis.fetch(url, init), roots = HOST_ROOTS }: GitHostsOptions = {}, token?: string,
): Promise<RepoVersions> {
  const host = new Host(repo, fetch, token);
  if (repo.host === 'github.com') {
    const api = `${roots.githubApi}/repos/${host.repo.path}`;
    const branch = (await host.json<{ default_branch?: string }>(api, host.missingRepo)).default_branch;
    if (!branch) {
      throw host.missingRepo();
    }
    const [head, tags] = await Promise.all([
      host.text(`${api}/commits/${pathOf(branch)}`, host.missingRef(branch), { Accept: 'application/vnd.github.sha' }),
      host.json<{ name?: string; commit?: { sha?: string } }[]>(`${api}/tags?per_page=100`, host.missingRepo),
    ]);
    return { head: { branch, commit: host.commitOf(head.trim(), branch) }, tags: tagsOf(tags.map(({ name, commit }) => ({ name, commit: commit?.sha }))) };
  }
  const api = `${roots.gitlabApi}/projects/${encodeURIComponent(host.repo.path)}`;
  const branch = gitlabDefaultBranch(host, await host.json<GitLabProject>(api, host.missingRepo));
  const [{ id: head }, tags] = await Promise.all([
    host.json<{ id?: string }>(`${api}/repository/commits/${encodeURIComponent(branch)}`, host.missingRef(branch)),
    host.json<{ name?: string; commit?: { id?: string } }[]>(`${api}/repository/tags?per_page=100`, host.missingRepo),
  ]);
  return { head: { branch, commit: host.commitOf(head, branch) }, tags: tagsOf(tags.map(({ name, commit }) => ({ name, commit: commit?.id }))) };
}

// The tags a host listed that name a commit
const tagsOf = (listed: { name?: string; commit?: string }[]): RepoVersions['tags'] =>
  (Array.isArray(listed) ? listed : []).flatMap(({ name, commit }) =>
    (typeof name === 'string' && typeof commit === 'string' && /^[0-9a-f]{40}$/.test(commit) ? [{ name, commit }] : []));

async function github(host: Host, ref: string | undefined, roots: HostRoots): Promise<GitTree> {
  const api = `${roots.githubApi}/repos/${host.repo.path}`;
  const name = ref ?? (await host.json<{ default_branch?: string }>(api, host.missingRepo)).default_branch;
  if (!name) {
    throw host.missingRepo();
  }
  // Only the commit's sha, as text
  const commit = (await host.text(`${api}/commits/${pathOf(name)}`, host.missingRef(name), { Accept: 'application/vnd.github.sha' })).trim();
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    throw new RpcError(Code.UNAVAILABLE, `${host.name} answered ${JSON.stringify(commit.slice(0, 80))} for the commit of ${name}`);
  }
  const tree = await host.json<{ sha?: string; truncated?: boolean; tree?: { path: string; type: string; size?: number; mode?: string; sha?: string }[] }>(
    `${api}/git/trees/${commit}?recursive=1`, host.missingRef(name),
  );
  if (tree.truncated) {
    throw new RpcError(Code.RESOURCE_EXHAUSTED, `${host.name} has more files than GitHub lists at once, so the app can't read it`);
  }
  const listed = tree.tree ?? [];
  return {
    ref: name, commit, ...(typeof tree.sha === 'string' && { tree: tree.sha }),
    files: listed.filter(({ type }) => type === 'blob').map((file) => fileOf(file)),
    entries: entriesOf(listed),
    // A private repo's files come through the API, which takes the token, raw
    read: (path, limit) => (host.token === undefined
      ? host.bytes(`${roots.githubRaw}/${host.repo.path}/${commit}/${pathOf(path)}`, host.missingFile(path), limit)
      : host.bytes(`${api}/contents/${pathOf(path)}?ref=${commit}`, host.missingFile(path), limit, { Accept: 'application/vnd.github.raw+json' })),
    commitsSince: async (base) => {
      const { commits } = await host.json<{ commits?: { commit?: { message?: string } }[] }>(`${api}/compare/${base}...${commit}`, host.missingRef(base));
      return (commits ?? []).map(({ commit: { message = '' } = {} }) => message);
    },
  };
}

async function gitlab(host: Host, ref: string | undefined, roots: HostRoots): Promise<GitTree> {
  const api = `${roots.gitlabApi}/projects/${encodeURIComponent(host.repo.path)}`;
  const name = ref ?? gitlabDefaultBranch(host, await host.json<GitLabProject>(api, host.missingRepo));
  const { id: commit } = await host.json<{ id?: string }>(`${api}/repository/commits/${encodeURIComponent(name)}`, host.missingRef(name)).catch(
    async (error: unknown) => {
      // GitLab answers an empty project's every ref as one it hasn't, which only the project tells apart
      if (ref !== undefined && error instanceof RpcError && error.code === Code.NOT_FOUND && (await gitlabEmpty(host, api))) {
        throw host.emptyRepo();
      }
      throw error;
    },
  );
  if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new RpcError(Code.UNAVAILABLE, `${host.name} answered no commit for ${name}`);
  }
  const listed: Listed[] = [];
  // The tree comes 100 files a page, each page naming the next one
  for (let page: string | null = '1'; page; ) {
    const { body, next }: { body: { path: string; type: string; mode?: string; id?: string }[]; next: string | null } = await host.page(
      `${api}/repository/tree?ref=${commit}&recursive=true&per_page=100&page=${page}`, host.missingRef(name),
    );
    listed.push(...body.map(({ path, type, mode, id }) => ({ path, type, mode, sha: id })));
    page = next;
  }
  return {
    ref: name, commit, files: listed.filter(({ type }) => type === 'blob').map((file) => fileOf(file)), entries: entriesOf(listed),
    read: (path, limit) => host.bytes(`${api}/repository/files/${encodeURIComponent(path)}/raw?ref=${commit}`, host.missingFile(path), limit),
    commitsSince: async (base) => {
      const { commits } = await host.json<{ commits?: { message?: string }[] }>(`${api}/repository/compare?from=${base}&to=${commit}`, host.missingRef(base));
      return (commits ?? []).map(({ message = '' }) => message);
    },
  };
}

// What the app reads of a GitLab project. Asked without a token, GitLab leaves out empty_repo, and
// an empty project's default branch is null; asked with one, empty_repo says it
interface GitLabProject {
  default_branch?: string | null;
  empty_repo?: boolean;
}

// Whether a project GitLab answered is empty: as empty_repo says where GitLab gives it, else as its
// default branch is missing, which only an empty project's is
const gitlabProjectEmpty = ({ default_branch: branch, empty_repo: empty }: GitLabProject): boolean =>
  typeof empty === 'boolean' ? empty : !branch;

// A GitLab project's default branch, refusing an empty project as empty, and one with no branch as missing
function gitlabDefaultBranch(host: Host, project: GitLabProject): string {
  if (gitlabProjectEmpty(project)) {
    throw host.emptyRepo();
  }
  if (!project.default_branch) {
    throw host.missingRepo();
  }
  return project.default_branch;
}

// Whether GitLab says the project is empty, or false where it doesn't answer, as for a private one
async function gitlabEmpty(host: Host, api: string): Promise<boolean> {
  try {
    return gitlabProjectEmpty(await host.json<GitLabProject>(api, host.missingRepo));
  } catch {
    return false;
  }
}

// An entry of a tree as a host lists it: GitHub names its SHA-1 `sha`, and GitLab `id`
interface Listed {
  path: string;
  type: string;
  size?: number;
  mode?: string;
  sha?: string;
}

// A file a host lists
const fileOf = ({ path, size, mode, sha }: Listed): TreeFile => ({
  path, ...(size !== undefined && { size }), ...(typeof sha === 'string' && { sha }), ...(typeof mode === 'string' && { mode }),
  ...(mode === LINK_MODE && { link: true as const }),
});

// The folders and submodules a host lists, with their SHA-1s
const entriesOf = (listed: Listed[]): TreeEntry[] =>
  listed.flatMap(({ path, type, mode, sha }) =>
    ((type === 'tree' || type === 'commit') && typeof mode === 'string' && typeof sha === 'string' ? [{ path, type, mode, sha }] : []));

/** A path's parts, each percent-encoded, joined by `/`. */
export const pathOf = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

/**
 * Why GitHub refused to let the user's token write the repo at `path`, and which setting to
 * change, from GitHub's answer to the write, when there is one. GitHub's message says
 * whose token it refused: dagboard.ai's app, which reaches only the repos it's installed
 * on, or a fine-grained token, which a public repo answers to reads it wasn't given, so the push
 * gets as far as its first write. A classic token's answers list its scopes. Any write a push
 * makes needs Contents to be Read and write, and a browser can't read the header that names the
 * permission, X-Accepted-GitHub-Permissions, which GitHub doesn't expose to other origins.
 */
export async function githubCantWrite(path: string, response?: Response): Promise<string> {
  const name = `github.com/${path}`;
  const owner = path.split('/')[0];
  let said = '';
  try {
    said = String(((await response?.json()) as { message?: unknown } | undefined)?.message ?? '');
  } catch {
    // An answer with no JSON says nothing more
  }
  if (said.includes('by integration')) {
    return `dagboard.ai's GitHub app can't write to ${name}: it reaches only the repos it's installed on. Add this repo to them with Choose them on GitHub, then try again.`;
  }
  const scopes = said.includes('by personal access token') ? null : response?.headers.get('X-OAuth-Scopes') ?? null;
  if (scopes !== null) {
    return scopes.split(',').some((scope) => scope.trim() === 'repo')
      ? `Your token has the repo scope, but your GitHub account can't write to ${name}: ask ${owner} to give you write access to it.`
      : `Your classic token can't write to ${name}: give it the repo scope at https://github.com/settings/tokens, or the public_repo scope for a public repo.`;
  }
  return `Your token can't write to ${name}. Edit it on GitHub at https://github.com/settings/personal-access-tokens: under Repository access, choose All repositories or select this repo, and under Repository permissions, set Contents to Read and write. Its Resource owner must be ${owner}, and if that's an organization, it may have to approve the token first.`;
}

/**
 * Why GitLab refused to let the user's token write the project at `path`, where its 403 answer says
 * the branch is protected, or undefined for any other refusal. GitLab protects a project's default
 * branch for Maintainers alone, unless its rule allows Developers, so a Developer, who may push
 * to other branches, is refused there with "You are not allowed to push into this branch".
 */
export async function gitlabProtected(path: string, response?: Response): Promise<string | undefined> {
  let said = '';
  try {
    said = JSON.stringify(((await response?.clone().json()) as { message?: unknown } | undefined)?.message ?? '');
  } catch {
    // An answer with no JSON says nothing more
  }
  return /not allowed to push into this branch/i.test(said)
    ? `The branch is protected in gitlab.com/${path}, and your role may not push to it: ask a Maintainer to allow Developers to push to it, or use another branch.`
    : undefined;
}

/**
 * Why GitHub refused to move, or make, the branch `branch` of the repo at `path`, from its 422
 * answer, where the branch is still where the push found it, so it didn't move meanwhile: a branch
 * protection rule or a ruleset, such as one that takes changes through pull requests alone, or
 * that waits for required status checks, which GitHub's message names.
 */
export async function githubRefusedRef(path: string, branch: string, response: Response): Promise<string> {
  let said = '';
  try {
    said = String(((await response.json()) as { message?: unknown } | undefined)?.message ?? '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  } catch {
    // An answer with no JSON says nothing more
  }
  return `GitHub refused to move the branch ${branch} of github.com/${path}${said === '' ? '' : ` ("${said}")`}: a branch protection rule or a ruleset may protect it. Push to another branch, or ask the repo's admins to let you push to this one.`;
}

/**
 * What to tell the user when the host limits the requests it takes from `from`, or undefined when
 * `response` isn't such a limit. GitHub answers 403 once the hour's requests are used up, with
 * X-RateLimit-Remaining 0, and GitLab 429. GitHub's secondary limits, such as 80 writes a minute,
 * which a push of many files reaches, answer 403 or 429 with requests left in the hour, and a
 * Retry-After or a message that names them: the user waits, as the token is fine.
 */
export async function rateLimited(host: string, from: string, response: Response): Promise<string | undefined> {
  if (response.status !== 403 && response.status !== 429) {
    return undefined;
  }
  const remaining = response.headers.get('X-RateLimit-Remaining') ?? response.headers.get('RateLimit-Remaining');
  const retryAfter = response.headers.get('Retry-After');
  if (remaining !== '0' && (retryAfter !== null || await saysSecondaryLimit(response))) {
    return `${host} takes only so many requests at once, and has had more than that from ${from}. Try again in ${waitOf(retryAfter)}.`;
  }
  if (response.status === 429 || remaining === '0') {
    const reset = Number(response.headers.get('X-RateLimit-Reset') ?? response.headers.get('RateLimit-Reset'));
    const when = Number.isFinite(reset) && reset > 0 ? ` It allows more at ${new Date(reset * 1000).toLocaleTimeString()}.` : '';
    return `${host} has had all the requests it takes from ${from} for now.${when}`;
  }
  return undefined;
}

// Whether a 403's message names a secondary rate limit, which GitHub's does, as "You have exceeded a secondary rate limit"
async function saysSecondaryLimit(response: Response): Promise<boolean> {
  try {
    return /secondary rate limit/i.test(await response.clone().text());
  } catch {
    return false;
  }
}

// How long Retry-After, in seconds or as a date, says to wait, rounded up to minutes; GitHub says a minute without one
function waitOf(retryAfter: string | null): string {
  const seconds = retryAfter === null ? NaN
    : /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter) : (Date.parse(retryAfter) - Date.now()) / 1000;
  const minutes = Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds / 60)) : 1;
  return minutes === 1 ? 'a minute' : `${minutes} minutes`;
}

// Whether `error` refuses a repo as empty (Host.emptyRepo)
const isEmptyRepo = (error: RpcError): boolean =>
  error.details.some((detail) => {
    const { reason, domain } = detail as { reason?: unknown; domain?: unknown };
    return reason === EMPTY_REPO && domain === GIT_HOSTS_ERROR_DOMAIN;
  });

// A repo's host, which answers its requests, with the user's token for a private repo, or says why it doesn't
class Host {
  readonly repo: HostedRepo;
  readonly name: string;
  readonly token?: string;
  private readonly fetch: Fetch;

  constructor(repo: HostedRepo, fetch: Fetch, token?: string) {
    this.repo = repo;
    this.name = `${repo.host}/${repo.path}`;
    this.fetch = fetch;
    this.token = token;
  }

  missingRepo = (): RpcError => new RpcError(Code.NOT_FOUND, this.token === undefined
    ? `There's no public repo ${this.name}. Check its URL; for a private repo, add it as a source with your token for ${this.repo.host}.`
    : `There's no repo ${this.name} that your token can see. Check its URL, and that the token can read the repo.`);
  missingRef = (ref: string) => (): RpcError =>
    new RpcError(Code.NOT_FOUND, `${this.name} has no branch, tag or commit ${JSON.stringify(ref)}, or isn't a ${this.token === undefined ? 'public repo' : 'repo your token can see'}`);
  missingFile = (path: string) => (): RpcError => new RpcError(Code.NOT_FOUND, `${this.name} has no file ${path}`);
  // A repo with no commit, whose ErrorInfo lets the app say so in the user's language
  emptyRepo = (): RpcError => new RpcError(Code.FAILED_PRECONDITION, `The repo ${this.name} is empty: it has no commit yet.`, [
    { '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: EMPTY_REPO, domain: GIT_HOSTS_ERROR_DOMAIN, metadata: { repo: this.name } },
  ]);

  // A commit's full sha, as a host answered it for `ref`, or UNAVAILABLE for anything else
  commitOf(commit: unknown, ref: string): string {
    if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/.test(commit)) {
      throw new RpcError(Code.UNAVAILABLE, `${this.name} answered no commit for ${ref}`);
    }
    return commit;
  }

  async json<T>(url: string, missing: () => RpcError): Promise<T> {
    return (await (await this.get(url, missing, { Accept: 'application/json' })).json()) as T;
  }

  // Whether the host answers `url`, rather than that it has nothing there, or that the repo is empty
  async has(url: string): Promise<boolean> {
    try {
      await (await this.get(url, () => new RpcError(Code.NOT_FOUND, url), { Accept: 'application/json' })).body?.cancel();
      return true;
    } catch (error) {
      if (error instanceof RpcError && (error.code === Code.NOT_FOUND || isEmptyRepo(error))) {
        return false;
      }
      throw error;
    }
  }

  async text(url: string, missing: () => RpcError, headers: Record<string, string>): Promise<string> {
    return (await this.get(url, missing, headers)).text();
  }

  // The body, read until it has more than `limit` bytes, when it's dropped and the answer is undefined
  async bytes(url: string, missing: () => RpcError, limit = Infinity, headers?: Record<string, string>): Promise<Uint8Array | undefined> {
    const response = await this.get(url, missing, headers);
    try {
      if (Number(response.headers.get('Content-Length')) > limit) {
        await response.body?.cancel();
        return undefined;
      }
      if (response.body === null || limit === Infinity) {
        return new Uint8Array(await response.arrayBuffer());
      }
      // The length may be the compressed body's, or missing, so the body is counted as it comes
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        size += chunk.value.length;
        if (size > limit) {
          await reader.cancel();
          return undefined;
        }
        chunks.push(chunk.value);
      }
      const bytes = new Uint8Array(size);
      chunks.reduce((at, chunk) => (bytes.set(chunk, at), at + chunk.length), 0);
      return bytes;
    } catch (err) {
      throw this.unreachable(err);
    }
  }

  // A JSON page, and the next page's number, which GitLab's X-Next-Page gives, empty on the last
  async page<T>(url: string, missing: () => RpcError): Promise<{ body: T; next: string | null }> {
    const response = await this.get(url, missing, { Accept: 'application/json' });
    return { body: (await response.json()) as T, next: response.headers.get('X-Next-Page') || null };
  }

  private unreachable = (err: unknown): RpcError =>
    new RpcError(Code.UNAVAILABLE, `The app couldn't reach ${this.repo.host}: ${err instanceof Error ? err.message : String(err)}`);

  private async get(url: string, missing: () => RpcError, headers?: Record<string, string>): Promise<Response> {
    const fetch = this.fetch;
    const sent = this.token === undefined ? headers : { ...headers, Authorization: `Bearer ${this.token}` };
    let response: Response;
    try {
      response = await fetch(url, sent === undefined ? undefined : { headers: sent });
    } catch (err) {
      throw this.unreachable(err);
    }
    if (response.ok) {
      return response;
    }
    const limited = await rateLimited(this.repo.host, this.token === undefined ? 'this computer without an account' : 'your token', response);
    if (limited !== undefined) {
      throw new RpcError(Code.RESOURCE_EXHAUSTED, limited);
    }
    if (response.status === 401 && this.token !== undefined) {
      throw new RpcError(Code.UNAUTHENTICATED, `${this.repo.host} refused your token: it may be wrong or expired. Give a new one.`);
    }
    if (response.status === 403 && this.token !== undefined) {
      throw new RpcError(Code.PERMISSION_DENIED, `Your token can't read ${this.name}: give it read access to the repo's contents.`);
    }
    // GitHub answers 409 for an empty repo's commits, trees and files, whatever the ref
    if (response.status === 409 && this.repo.host === 'github.com') {
      throw this.emptyRepo();
    }
    // and 422 for a ref it can't resolve
    if (response.status === 404 || response.status === 409 || response.status === 422) {
      throw missing();
    }
    throw new RpcError(Code.UNAVAILABLE, `${this.repo.host} answered ${response.status} ${response.statusText} for ${this.name}`.trimEnd());
  }
}
