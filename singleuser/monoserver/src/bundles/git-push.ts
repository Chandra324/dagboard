// Pushing the workspace to a repo on GitHub or GitLab, through the hosts' own REST APIs,
// which answer any origin's CORS requests, with the user's token for the host, which the call's
// metadata brings and nothing here keeps. A push is one commit on the default branch, on top of its
// last one, of the files a repo to share holds: those the branch doesn't have, or has otherwise, and
// the deletes of the files in the workspace's own folders that the workspace no longer has. The
// branch's other files, such as a licence, stay as they are. A file is the same when its git blob's
// SHA-1 is the one the branch's tree has, so a push sends only what changed, and none at all when
// nothing did.
//
// The push is refused, as `moved`, when the branch moved since the workspace's last push to it, or
// has a workspace that this one never pushed, unless the user pushes on top of it.
//
// The user's own commits to a git library are pushed as they are, each with its message,
// time and tree, to a branch of a repo of theirs, typically their fork of the library's repo, on
// top of the repo's commit they start on, which that repo must have. So are the saves into a git
// source the user may push to, to its own branch.
//
// GitHub takes the repo, the branch's ref, the commit's tree, its files listed at once, a blob for
// each binary file that changed, the tree with the text files in it, the commit, and the ref moved
// to it, which GitHub refuses unless the commit follows the one the push started from. An empty repo
// first gets the README as its first commit, through the contents API, since its git API refuses
// to write anything until the repo has a commit. GitLab takes the project, the branch, its tree, 100
// files a page, and one commit of the changes as actions, which follows whatever the branch has then.
// A branch push to GitLab sends each commit so, and refuses one that didn't follow the commit before.

import type { HostedRepo, RepoPush } from '@microquant/contracts/bundles';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { base64Encode } from '@bufbuild/protobuf/wire';
import { githubCantWrite, githubRefusedRef, gitlabProtected, HOST_ROOTS, rateLimited, pathOf, type Fetch, type GitHostsOptions, type HostRoots } from './git-hosts.ts';

/** What a push sends, and how. */
export interface Push {
  /** The files a repo to share holds, by path in the repo. */
  files: Map<string, Uint8Array>;
  /** Whether a path is in the workspace's own folders, whose files the workspace no longer has are deleted. */
  owned(path: string): boolean;
  message: string;
  /** The user's token for the host. */
  token: string;
  /** The commit of the workspace's last push to the branch, if any. */
  last?: string;
  /** Pushes on top of the branch as it is, though it moved since `last`, or has a workspace this one never pushed. */
  onTop?: boolean;
}

/** The file whose presence says that a branch holds a workspace (repo.ts). */
const LOCK = '.dagboard/lock.json';
/** The file an empty repo's first commit holds. */
const FIRST = 'README.md';

/**
 * Pushes `push.files` to the default branch of `repo`, and resolves with how it went. Rejects with
 * UNAUTHENTICATED for a token the host refuses, PERMISSION_DENIED for one that can't write the
 * repo, or for a branch that GitHub's protection rules or rulesets don't let it move, NOT_FOUND
 * for a repo that isn't there or that the token can't see, ABORTED when the branch moved while
 * pushing, RESOURCE_EXHAUSTED once the host's limit of requests is used up or for a tree too large
 * for the host to list, and UNAVAILABLE when the host can't be reached or fails.
 */
export function pushRepo(
  repo: HostedRepo, push: Push, { fetch = (url, init) => globalThis.fetch(url, init), roots = HOST_ROOTS }: GitHostsOptions = {},
): Promise<RepoPush> {
  const api = new Api(repo, push.token, fetch);
  return repo.host === 'github.com' ? github(api, push, roots) : gitlab(api, push, roots);
}

/** One of the user's commits, which a branch push sends on top of the one before it. */
export interface BranchCommit {
  /** Its message, as git keeps it, with the newline it ends with. */
  message: string;
  /** When it was made, which git keeps in whole seconds. */
  time: Date;
  /** Its tree's SHA-1, which the host's tree must have too. */
  tree: string;
  /** The files it adds or changes, by path, with their mode, and those it deletes, as null. */
  files: ReadonlyMap<string, { mode: string; bytes: Uint8Array } | null>;
  /** Those of `files` that the commit before it hasn't, which GitLab creates rather than updates. Default: none. */
  added?: ReadonlySet<string>;
}

/** What a branch push sends, and where. */
interface BranchPush {
  /** The commit the branch starts on, which the repo must have. */
  base: string;
  branch: string;
  /** The commits, oldest first. */
  commits: readonly BranchCommit[];
  /** The commits' author and committer. */
  author: { name: string; email: string };
  /** The user's token for the host. */
  token: string;
}

/**
 * Pushes `push.commits` to the branch `push.branch` of `repo` on top of `push.base`, and resolves
 * with the last commit's sha there. On GitHub, the branch is made, or moved on when it holds an
 * earlier push of the same commits, which GitHub names by the same shas again. On GitLab,
 * each commit is one of its commit-actions API's, which names it by a sha of its own, on a branch
 * that is made at the base, or is at it. Rejects as pushRepo() does, with FAILED_PRECONDITION for a
 * repo that hasn't the base commit, or whose branch has other commits.
 */
export function pushBranch(
  repo: HostedRepo, push: BranchPush, { fetch = (url, init) => globalThis.fetch(url, init), roots = HOST_ROOTS }: GitHostsOptions = {},
): Promise<string> {
  const api = new Api(repo, push.token, fetch);
  return repo.host === 'github.com' ? githubBranch(api, push, roots) : gitlabBranch(api, push, roots);
}

async function githubBranch(api: Api, push: BranchPush, roots: HostRoots): Promise<string> {
  const base = `${roots.githubApi}/repos/${api.repo.path}`;
  await api.json<unknown>('GET', base);
  // GitHub answers 404 or 422 for a commit the repo hasn't, and 409 for an empty repo
  const start = await api.json<{ tree?: { sha?: string } } | undefined>('GET', `${base}/git/commits/${push.base}`, undefined, [404, 409, 422]);
  if (start === undefined) {
    throw api.missingBase(push.base);
  }
  let tree = sha(start.tree?.sha, api);
  let head = push.base;
  for (const commit of push.commits) {
    const entries: Record<string, unknown>[] = [];
    for (const [path, file] of [...commit.files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      if (file === null) {
        entries.push({ path, mode: '100644', type: 'blob', sha: null });
      } else {
        const blob = await api.json<{ sha?: string }>('POST', `${base}/git/blobs`, { content: base64(file.bytes), encoding: 'base64' });
        entries.push({ path, mode: file.mode, type: 'blob', sha: sha(blob.sha, api) });
      }
    }
    const made = sha((await api.json<{ sha?: string }>('POST', `${base}/git/trees`, { base_tree: tree, tree: entries })).sha, api);
    if (made !== commit.tree) {
      throw new RpcError(Code.UNAVAILABLE, `GitHub built the tree ${made} for ${api.name}, not your commit's ${commit.tree}, so nothing was published`);
    }
    // In whole seconds, as git keeps it, so that GitHub builds the commit as the app did
    const signature = { ...push.author, date: new Date(Math.floor(commit.time.getTime() / 1000) * 1000).toISOString() };
    const pushed = await api.json<{ sha?: string }>('POST', `${base}/git/commits`, {
      message: commit.message, tree: made, parents: [head], author: signature, committer: signature,
    });
    head = sha(pushed.sha, api);
    tree = made;
  }
  const ref = `heads/${push.branch}`;
  const refAt = async () => (await api.json<{ object?: { sha?: string } } | undefined>('GET', `${base}/git/ref/${pathOf(ref)}`, undefined, [404]))?.object?.sha;
  const at = await refAt();
  // GitHub answers 422 for a ref made meanwhile, or one that isn't a fast-forward, and for one that
  // a branch protection rule or a ruleset refuses, which leaves the branch where it was
  if (at === undefined) {
    const made = await api.answer('POST', `${base}/git/refs`, { ref: `refs/${ref}`, sha: head }, [422]);
    if (made.status === 422) {
      throw (await refAt()) === undefined ? await api.refusedRef(push.branch, made) : api.movedMeanwhile(push.branch);
    }
  } else if (at !== head) {
    const updated = await api.answer('PATCH', `${base}/git/refs/${pathOf(ref)}`, { sha: head, force: false }, [422]);
    if (updated.status === 422) {
      throw (await refAt()) === push.base ? await api.refusedRef(push.branch, updated) : api.otherCommits(push.branch);
    }
  }
  return head;
}

async function gitlabBranch(api: Api, push: BranchPush, roots: HostRoots): Promise<string> {
  const project = `${roots.gitlabApi}/projects/${encodeURIComponent(api.repo.path)}`;
  await api.json<unknown>('GET', project);
  if ((await api.json<unknown>('GET', `${project}/repository/commits/${push.base}`, undefined, [404])) === undefined) {
    throw api.missingBase(push.base);
  }
  const branch = `${project}/repository/branches/${encodeURIComponent(push.branch)}`;
  let head = (await api.json<{ commit?: { id?: string } } | undefined>('GET', branch, undefined, [404]))?.commit?.id;
  if (head === undefined) {
    // GitLab answers 400 for a branch made meanwhile
    const made = await api.json<{ commit?: { id?: string } } | undefined>(
      'POST', `${project}/repository/branches?branch=${encodeURIComponent(push.branch)}&ref=${push.base}`, undefined, [400],
    );
    if (made === undefined) {
      throw api.movedMeanwhile(push.branch);
    }
    head = push.base;
  }
  if (head !== push.base) {
    throw api.otherCommits(push.branch);
  }
  for (const commit of push.commits) {
    const actions = [...commit.files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([path, file]) => (file === null
      ? { action: 'delete', file_path: path }
      : { action: commit.added?.has(path) ? 'create' : 'update', file_path: path, content: base64(file.bytes), encoding: 'base64' }));
    // GitLab answers 400 for an action that no longer fits the branch, such as a file created meanwhile
    const made = await api.json<{ id?: string; parent_ids?: string[] } | undefined>('POST', `${project}/repository/commits`, {
      branch: push.branch, commit_message: commit.message, actions, author_name: push.author.name, author_email: push.author.email,
    }, [400]);
    if (made === undefined) {
      throw api.movedMeanwhile(push.branch);
    }
    // GitLab commits on top of whatever the branch has, which must be the commit before
    if (made.parent_ids?.[0] !== head) {
      throw api.movedMeanwhile(push.branch);
    }
    head = sha(made.id, api);
  }
  return head;
}

async function github(api: Api, push: Push, roots: HostRoots): Promise<RepoPush> {
  const base = `${roots.githubApi}/repos/${api.repo.path}`;
  const { default_branch: branch } = await api.json<{ default_branch?: string }>('GET', base);
  if (!branch) {
    throw api.missingRepo();
  }
  const ref = `${base}/git/refs/heads/${pathOf(branch)}`;
  // GitHub answers 409 for an empty repo
  let head = (await api.json<{ object?: { sha?: string } } | undefined>('GET', `${base}/git/ref/heads/${pathOf(branch)}`, undefined, [404, 409]))?.object?.sha;
  let first = false;
  if (head === undefined) {
    const readme = push.files.get(FIRST) ?? new Uint8Array();
    const created = await api.json<{ commit?: { sha?: string } }>('PUT', `${base}/contents/${FIRST}`, { message: push.message, content: base64(readme), branch });
    head = sha(created.commit?.sha, api);
    first = true;
  }
  const { tree: { sha: treeSha } = {} } = await api.json<{ tree?: { sha?: string } }>('GET', `${base}/git/commits/${head}`);
  const tree = await api.json<{ truncated?: boolean; tree?: { path: string; type: string; sha: string }[] }>(
    'GET', `${base}/git/trees/${sha(treeSha, api)}?recursive=1`,
  );
  if (tree.truncated) {
    throw new RpcError(Code.RESOURCE_EXHAUSTED, `${api.name} has more files than GitHub lists at once, so the app can't push to it`);
  }
  const blobs = new Map((tree.tree ?? []).filter(({ type }) => type === 'blob').map(({ path, sha: blob }) => [path, blob]));
  const { put, removed } = await changesOf(push, blobs);
  if (put.length + removed.length === 0) {
    return first ? { kind: 'pushed', branch, commit: head, changed: 1 } : { kind: 'unchanged', branch, commit: head };
  }
  if (!first) {
    const moved = await movedSince(push, blobs, head, async (last) => {
      const compared = await api.json<{ commits?: { commit?: { message?: string } }[] } | undefined>('GET', `${base}/compare/${last}...${head}`, undefined, [404]);
      return (compared?.commits ?? []).map(({ commit: { message = '' } = {} }) => message);
    });
    if (moved) {
      return { kind: 'moved', branch, head, ...(push.last !== undefined && { last: push.last }), commits: moved };
    }
  }
  // Text goes in the tree as it is, and anything else as a blob of its own
  const entries: Record<string, unknown>[] = [];
  for (const [path, bytes] of put) {
    const content = textOf(bytes);
    if (content !== undefined) {
      entries.push({ path, mode: '100644', type: 'blob', content });
    } else {
      const blob = await api.json<{ sha?: string }>('POST', `${base}/git/blobs`, { content: base64(bytes), encoding: 'base64' });
      entries.push({ path, mode: '100644', type: 'blob', sha: sha(blob.sha, api) });
    }
  }
  entries.push(...removed.map((path) => ({ path, mode: '100644', type: 'blob', sha: null })));
  const made = await api.json<{ sha?: string }>('POST', `${base}/git/trees`, { base_tree: treeSha, tree: entries });
  const commit = await api.json<{ sha?: string }>('POST', `${base}/git/commits`, { message: push.message, tree: sha(made.sha, api), parents: [head] });
  // A ref that isn't a fast-forward any more, since the branch moved meanwhile, is refused with 422,
  // and so is one that a branch protection rule or a ruleset refuses, where the branch is still at the head
  const updated = await api.answer('PATCH', ref, { sha: sha(commit.sha, api), force: false }, [422]);
  if (updated.status === 422) {
    const now = await api.json<{ object?: { sha?: string } } | undefined>('GET', `${base}/git/ref/heads/${pathOf(branch)}`, undefined, [404, 409]);
    throw now?.object?.sha === head ? await api.refusedRef(branch, updated) : api.movedMeanwhile(branch);
  }
  return { kind: 'pushed', branch, commit: sha(commit.sha, api), changed: put.length + removed.length + (first ? 1 : 0) };
}

async function gitlab(api: Api, push: Push, roots: HostRoots): Promise<RepoPush> {
  const project = `${roots.gitlabApi}/projects/${encodeURIComponent(api.repo.path)}`;
  const { default_branch: named, empty_repo: empty } = await api.json<{ default_branch?: string | null; empty_repo?: boolean }>('GET', project);
  const branch = named || 'main';
  const head = empty
    ? undefined
    : (await api.json<{ commit?: { id?: string } } | undefined>('GET', `${project}/repository/branches/${encodeURIComponent(branch)}`, undefined, [404]))?.commit?.id;
  const blobs = new Map<string, string>();
  // The tree comes 100 files a page, each page naming the next one
  for (let page: string | null = head === undefined ? null : '1'; page; ) {
    const { body, next } = await api.page<{ id: string; path: string; type: string }[]>(
      `${project}/repository/tree?ref=${head}&recursive=true&per_page=100&page=${page}`,
    );
    for (const { id, path, type } of body) {
      if (type === 'blob') {
        blobs.set(path, id);
      }
    }
    page = next;
  }
  const { put, removed } = await changesOf(push, blobs);
  if (head !== undefined && put.length + removed.length === 0) {
    return { kind: 'unchanged', branch, commit: head };
  }
  if (head !== undefined) {
    const moved = await movedSince(push, blobs, head, async (last) => {
      const compared = await api.json<{ commits?: { message?: string }[] } | undefined>(
        'GET', `${project}/repository/compare?from=${last}&to=${head}`, undefined, [404],
      );
      return (compared?.commits ?? []).map(({ message = '' }) => message);
    });
    if (moved) {
      return { kind: 'moved', branch, head, ...(push.last !== undefined && { last: push.last }), commits: moved };
    }
  }
  const actions = [
    ...put.map(([path, bytes]) => {
      const text = textOf(bytes);
      return {
        action: blobs.has(path) ? 'update' : 'create', file_path: path,
        ...(text === undefined ? { content: base64(bytes), encoding: 'base64' } : { content: text, encoding: 'text' }),
      };
    }),
    ...removed.map((path) => ({ action: 'delete', file_path: path })),
  ];
  // GitLab answers 400 for an action that no longer fits the branch, such as a file created meanwhile
  const commit = await api.json<{ id?: string } | undefined>(
    'POST', `${project}/repository/commits`, { branch, commit_message: push.message, actions }, [400],
  );
  if (commit === undefined) {
    throw api.movedMeanwhile(branch);
  }
  return { kind: 'pushed', branch, commit: sha(commit.id, api), changed: actions.length };
}

// The files to write, as the branch's blobs differ, and the files of the workspace's own folders to delete
async function changesOf(push: Push, blobs: Map<string, string>): Promise<{ put: [string, Uint8Array][]; removed: string[] }> {
  const put: [string, Uint8Array][] = [];
  for (const [path, bytes] of [...push.files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (blobs.get(path) !== (await blobSha(bytes))) {
      put.push([path, bytes]);
    }
  }
  const removed = [...blobs.keys()].filter((path) => push.owned(path) && !push.files.has(path)).sort();
  return { put, removed };
}

// The messages of the commits the branch has had since the workspace's last push, oldest first,
// when it moved since, or none when it has a workspace this one never pushed; undefined when the
// push may go on top of it
async function movedSince(
  push: Push, blobs: Map<string, string>, head: string, commitsSince: (last: string) => Promise<string[]>,
): Promise<string[] | undefined> {
  if (push.onTop) {
    return undefined;
  }
  if (push.last === undefined) {
    return blobs.has(LOCK) ? [] : undefined;
  }
  return push.last === head ? undefined : commitsSince(push.last);
}

/** The SHA-1 git names a blob of these bytes by. */
export async function blobSha(bytes: Uint8Array): Promise<string> {
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const object = new Uint8Array(header.length + bytes.length);
  object.set(header);
  object.set(bytes, header.length);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', object));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// The bytes as text, when they're UTF-8 with no NUL, which git would call binary, else undefined
function textOf(bytes: Uint8Array): string | undefined {
  if (bytes.includes(0)) {
    return undefined;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

const base64 = (bytes: Uint8Array): string => base64Encode(bytes);

// A commit's or a tree's sha from the host's answer, which must have one
function sha(value: string | undefined, api: Api): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{40}$/.test(value)) {
    throw new RpcError(Code.UNAVAILABLE, `${api.repo.host} answered no commit for ${api.name}`);
  }
  return value;
}

// A repo's host, which answers the push's requests with the user's token, or says why it doesn't
class Api {
  readonly repo: HostedRepo;
  readonly name: string;
  private readonly token: string;
  private readonly fetch: Fetch;

  constructor(repo: HostedRepo, token: string, fetch: Fetch) {
    this.repo = repo;
    this.name = `${repo.host}/${repo.path}`;
    this.token = token;
    this.fetch = fetch;
  }

  missingRepo = (): RpcError =>
    new RpcError(Code.NOT_FOUND, `There's no repo ${this.name} that your token can see. Check the repo's URL, and that the token has access to it.`);

  missingBase = (commit: string): RpcError => new RpcError(
    Code.FAILED_PRECONDITION,
    `${this.name} doesn't have the commit ${commit.slice(0, 7)} your changes start on, so nothing was published. Sync the fork with the library's repo, or publish to another repo.`,
  );

  otherCommits = (branch: string): RpcError => new RpcError(
    Code.FAILED_PRECONDITION,
    `The branch ${branch} of ${this.name} has commits that aren't the ones you're publishing, so nothing was published. Delete that branch, or publish to another repo.`,
  );

  refusedRef = async (branch: string, response: Response): Promise<RpcError> =>
    new RpcError(Code.PERMISSION_DENIED, await githubRefusedRef(this.repo.path, branch, response));

  movedMeanwhile = (branch: string): RpcError =>
    new RpcError(Code.ABORTED, `The branch ${branch} of ${this.name} moved while the app pushed to it, so nothing was pushed. Push again.`);

  /**
   * The JSON the host answers, or undefined for an answer whose status is in `allowed`, which the
   * caller takes as it means.
   */
  async json<T>(method: string, url: string, body?: unknown, allowed: number[] = []): Promise<T> {
    const response = await this.send(method, url, body);
    if (allowed.includes(response.status)) {
      return undefined as T;
    }
    await this.check(method, response);
    return (await response.json()) as T;
  }

  /** The host's answer, which is ok, or has its status in `allowed`, which the caller reads. */
  async answer(method: string, url: string, body: unknown, allowed: number[]): Promise<Response> {
    const response = await this.send(method, url, body);
    if (!allowed.includes(response.status)) {
      await this.check(method, response);
    }
    return response;
  }

  // A JSON page, and the next page's number, which GitLab's X-Next-Page gives, empty on the last
  async page<T>(url: string): Promise<{ body: T; next: string | null }> {
    const response = await this.send('GET', url);
    await this.check('GET', response);
    return { body: (await response.json()) as T, next: response.headers.get('X-Next-Page') || null };
  }

  private async send(method: string, url: string, body?: unknown): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${this.token}` };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    try {
      return await this.fetch(url, { method, headers, ...(body !== undefined && { body: JSON.stringify(body) }) });
    } catch (err) {
      throw new RpcError(Code.UNAVAILABLE, `The app couldn't reach ${this.repo.host}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async check(method: string, response: Response): Promise<void> {
    if (response.ok) {
      return;
    }
    const limited = await rateLimited(this.repo.host, 'your token', response);
    if (limited !== undefined) {
      throw new RpcError(Code.RESOURCE_EXHAUSTED, limited);
    }
    if (response.status === 401) {
      throw new RpcError(Code.UNAUTHENTICATED, `${this.repo.host} refused your token: it may be wrong or expired. Paste a new one.`);
    }
    // GitHub answers 404 rather than 403 to some writes a token may not make, in a repo it can read
    if (this.repo.host === 'github.com' && (response.status === 403 || (response.status === 404 && method !== 'GET'))) {
      throw new RpcError(Code.PERMISSION_DENIED, await githubCantWrite(this.repo.path, response));
    }
    if (response.status === 403) {
      throw new RpcError(
        Code.PERMISSION_DENIED,
        (await gitlabProtected(this.repo.path, response)) ?? `Your token can't push to ${this.name}: give it the api scope, and at least the Developer role in this project.`,
      );
    }
    if (response.status === 404) {
      throw this.missingRepo();
    }
    throw new RpcError(Code.UNAVAILABLE, `${this.repo.host} answered ${response.status} ${response.statusText} for ${this.name}`.trimEnd());
  }
}
