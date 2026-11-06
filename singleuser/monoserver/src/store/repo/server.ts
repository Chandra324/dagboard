// A repo on a git server the user names by its URL, such as Gitea, Forgejo or `git
// http-backend`, as the workspace is kept in one: git's own smart HTTP protocol (version 0, which
// every such server speaks), called from the browser with the user's own token for the server, or
// none, where the server asks for none. The server must allow the app's origin (CORS), which a
// failed fetch says, since the browser doesn't say more.
//
// A sync reads the refs the server advertises, and only when the branch moved, the commit's
// snapshot: one fetch of the commit with a depth of 1, whose pack holds its trees and blobs, which
// this keeps for the repo until the next snapshot, so a blob the sync reads is one it already has.
// A commit builds the trees the changes touch on the head's, and pushes them with their blobs and
// the commit as one pack, which the server takes only while the branch is still at that head, as
// receive-pack checks: ABORTED, as GitHub's, when it moved.
//
// A source on the server reads the same way: a branch's or tag's commit, or the default
// branch's, fetched with a depth of 1, as a tree the workspace's git objects keep (tree()). A
// commit only a full sha names is fetched where the server lets a client ask for one.
//
// A token goes as basic auth's password, which Gitea, Forgejo, GitLab and GitHub take with any
// user name, and `<user>:<password>` as basic auth's own.
//
// The monoserver's worker may call any host, since no CSP can name such a server ahead (the app's
// vite/headers.ts), so this is what keeps it to the servers the user named: each request, before
// it's sent, must be on this server, which the user must have named (`named`), and the browser
// follows no redirect, which could take it, token and pushed pack, to another host.

import { base64Encode } from '@bufbuild/protobuf/wire';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { isCommit } from '@microquant/contracts/sources';
import { gitServer, type GitServer, type StorageRepo } from '@microquant/contracts/storage';
import type { GitTree, TreeEntry, TreeFile } from '../../bundles/git-hosts.ts';
import { messageOf } from '../../errors.ts';
import { FILE_MODE, gitOrder, LOCAL_AUTHOR, parseTree, SUBMODULE_MODE, treeBytes, TREE_MODE, type GitTreeEntry } from '../../sources/git-format.ts';
import { objectSha, writePack, type PackObject } from '../../sources/git-pack.ts';
import { DriveError, type DriveSession, type Fetch } from '../drive/api.ts';
import { moved, type RepoApi, type RepoChanges, type RepoCommit, type RepoFile, type RepoHead } from './api.ts';
import { concat, flush, pktLine, readPktLines, readServerPack } from './wire.ts';

const ZERO = '0'.repeat(40);
const LINK_MODE = '120000';
// The modes of a tree's files, as git writes them: a file, an executable and a symbolic link
const FILE_MODES = new Set([FILE_MODE, '100755', LINK_MODE]);
// The user name a token goes with, which the servers don't check
const TOKEN_USER = 'dagboard';
const AGENT = 'agent=dagboard.ai';

/** The refs a repo advertises, by name, and its capabilities. */
interface Advertised {
  refs: Map<string, string>;
  /** The commits that annotated tags point to, by the tags' names. */
  peeled: Map<string, string>;
  capabilities: Set<string>;
  /** Where HEAD points, where the server says. */
  head?: string;
}

/** A commit as a fetch read it: its tree and time, and the trees and blobs it reaches. */
interface Snapshot {
  commit: string;
  tree: string;
  time: number;
  trees: Map<string, GitTreeEntry[]>;
  blobs: Map<string, Uint8Array>;
}

interface GitServerOptions {
  /** Whether the user named the server, as the workspace's storage or a source: only then is it called. */
  named: (server: GitServer) => boolean;
  /** Default: the global fetch. */
  fetch?: Fetch;
  /** The clock commits are made on, in ms. Default: Date.now. */
  now?: () => number;
}

/** A git server's repos over its smart HTTP protocol, with the session's token, or none. */
export class GitServerRepos implements RepoApi {
  readonly host: GitServer;
  private readonly session: DriveSession;
  private readonly named: (server: GitServer) => boolean;
  private readonly fetch: Fetch;
  private readonly now: () => number;
  // The last snapshot read or pushed of each repo, by its path
  private readonly snapshots = new Map<string, Snapshot>();

  constructor(host: GitServer, session: DriveSession, { named, fetch = (url, init) => globalThis.fetch(url, init), now = Date.now }: GitServerOptions) {
    this.host = host;
    this.session = session;
    this.named = named;
    this.fetch = fetch;
    this.now = now;
  }

  async defaultBranch({ path }: Pick<StorageRepo, 'path'>): Promise<string> {
    const advertised = await this.advertised(path, 'git-upload-pack');
    // Reading the refs receive-pack advertises asks for the right to push, as a push does
    await this.advertised(path, 'git-receive-pack');
    return defaultName(advertised);
  }

  /**
   * The repo's tree at `ref`, a branch, a tag or a commit's full sha, or its default branch, as a
   * source reads it: its files and folders with their SHA-1s, and their bytes, from one
   * fetch of the commit with a depth of 1. NOT_FOUND for a ref the repo hasn't. The protocol
   * compares no commits without their history, so commitsSince() answers none.
   */
  async tree(path: string, ref?: string): Promise<GitTree> {
    const advertised = await this.advertised(path, 'git-upload-pack');
    const name = ref ?? defaultName(advertised);
    const commit = ref !== undefined && isCommit(ref)
      ? ref
      : advertised.peeled.get(`refs/tags/${name}`) ?? advertised.refs.get(`refs/heads/${name}`) ?? advertised.refs.get(`refs/tags/${name}`);
    if (commit === undefined) {
      throw new RpcError(Code.NOT_FOUND, `${this.name(path)} has no branch or tag ${name}`);
    }
    const snapshot = await this.snapshot({ host: this.host, path, branch: name }, commit);
    const files: TreeFile[] = [];
    const entries: TreeEntry[] = [];
    const bytes = new Map<string, Uint8Array>();
    const walk = (tree: string, prefix: string) => {
      for (const { mode, name: entry, sha } of snapshot.trees.get(tree) ?? []) {
        const at = `${prefix}${entry}`;
        if (mode === TREE_MODE) {
          entries.push({ path: at, type: 'tree', mode, sha });
          walk(sha, `${at}/`);
        } else if (mode === SUBMODULE_MODE) {
          entries.push({ path: at, type: 'commit', mode, sha });
        } else if (FILE_MODES.has(mode)) {
          const blob = snapshot.blobs.get(sha);
          if (blob !== undefined) {
            bytes.set(at, blob);
          }
          files.push({ path: at, sha, mode, size: blob?.length ?? 0, ...(mode === LINK_MODE && { link: true as const }) });
        }
      }
    };
    walk(snapshot.tree, '');
    return {
      ref: name, commit, files, entries, tree: snapshot.tree,
      read: async (file, limit) => {
        const blob = bytes.get(file);
        if (blob === undefined) {
          throw new RpcError(Code.NOT_FOUND, `${this.name(path)} has no file ${file} at ${commit}`);
        }
        return limit !== undefined && blob.length > limit ? undefined : blob;
      },
      commitsSince: async () => [],
    };
  }

  async ref(repo: StorageRepo): Promise<string | undefined> {
    const { refs } = await this.advertised(repo.path, 'git-upload-pack');
    const commit = refs.get(`refs/heads/${repo.branch}`);
    if (commit !== undefined) {
      return commit;
    }
    if ([...refs.keys()].some((ref) => ref.startsWith('refs/heads/'))) {
      throw new RpcError(Code.NOT_FOUND, `${this.name(repo.path)} has no branch ${repo.branch} that your token can see`);
    }
    // An empty repo, whose first commit makes the branch
    return undefined;
  }

  async head(repo: StorageRepo, commit: string): Promise<RepoHead> {
    const snapshot = await this.snapshot(repo, commit);
    const files = new Map<string, RepoFile>();
    const walk = (tree: string, prefix: string) => {
      for (const { mode, name, sha } of snapshot.trees.get(tree) ?? []) {
        if (mode === TREE_MODE) {
          walk(sha, `${prefix}${name}/`);
        } else if (FILE_MODES.has(mode)) {
          files.set(`${prefix}${name}`, { sha, size: snapshot.blobs.get(sha)?.length ?? 0 });
        }
      }
    };
    walk(snapshot.tree, '');
    return { commit, time: snapshot.time, files };
  }

  async blob(repo: StorageRepo, sha: string): Promise<Uint8Array> {
    const kept = this.snapshots.get(repo.path)?.blobs.get(sha);
    if (kept !== undefined) {
      return kept;
    }
    // A blob of a snapshot this tab no longer holds: the branch's head's, read again
    const commit = await this.ref(repo);
    const bytes = commit === undefined ? undefined : (await this.snapshot(repo, commit)).blobs.get(sha);
    if (bytes === undefined) {
      throw new DriveError(Code.UNAVAILABLE, `${this.name(repo.path)} has no file ${sha} on its branch ${repo.branch} any more`);
    }
    return bytes;
  }

  async commit(repo: StorageRepo, parent: RepoHead, changes: RepoChanges, message: string): Promise<RepoCommit> {
    const base = parent.commit === undefined ? undefined : await this.snapshot(repo, parent.commit);
    const trees = new Map(base?.trees);
    const blobs = new Map(base?.blobs);
    const objects: PackObject[] = [];
    const tree = await writeTree(base?.tree, changes, { trees, blobs, objects }) ?? (await emptyTree(trees, objects));
    const seconds = Math.floor(this.now() / 1000);
    const author = `${LOCAL_AUTHOR.name} <${LOCAL_AUTHOR.email}> ${seconds} +0000`;
    const parents = parent.commit === undefined ? '' : `parent ${parent.commit}\n`;
    const made: PackObject = { type: 'commit', bytes: encoder.encode(`tree ${tree}\n${parents}author ${author}\ncommitter ${author}\n\n${message}\n`) };
    const commit = await objectSha(made);
    objects.push(made);
    const ref = `refs/heads/${repo.branch}`;
    const body = concat([pktLine(`${parent.commit ?? ZERO} ${commit} ${ref}\0report-status ${AGENT}\n`), flush(), await writePack(objects)]);
    const answer = await this.call('POST', `${this.url(repo.path)}/git-receive-pack`, repo.path, {
      'Content-Type': 'application/x-git-receive-pack-request', Accept: 'application/x-git-receive-pack-result',
    }, body);
    const status = readPktLines(answer, this.name(repo.path)).lines;
    const unpacked = status.find((line) => line.startsWith('unpack '));
    if (unpacked !== undefined && unpacked !== 'unpack ok') {
      throw new DriveError(Code.UNAVAILABLE, `${this.name(repo.path)} didn't take the commit: ${unpacked.slice('unpack '.length)}`);
    }
    const refused = status.find((line) => line.startsWith(`ng ${ref} `));
    if (refused !== undefined) {
      // Git's versions word a moved branch differently ("cannot lock ref", and from 2.51 "incorrect
      // old value provided"), so the branch's ref says whether it moved
      if (await this.movedFrom(repo, parent.commit)) {
        throw moved(repo);
      }
      throw new RpcError(Code.PERMISSION_DENIED, `${this.name(repo.path)} refused the commit to ${repo.branch}: ${refused.slice(`ng ${ref} `.length)}`);
    }
    if (!status.includes(`ok ${ref}`)) {
      throw new DriveError(Code.UNAVAILABLE, `${this.name(repo.path)} didn't say it took the commit to ${repo.branch}`);
    }
    this.snapshots.set(repo.path, { commit, tree, time: seconds * 1000, trees, blobs });
    return { commit, follows: true };
  }

  // Whether the branch is no longer at `commit`, where a push expected it, or not there while it was
  private async movedFrom(repo: StorageRepo, commit: string | undefined): Promise<boolean> {
    try {
      return (await this.ref(repo)) !== commit;
    } catch (error) {
      return error instanceof RpcError && error.code === Code.NOT_FOUND && commit !== undefined;
    }
  }

  // The commit's snapshot, the one kept while it's that commit's, or else fetched
  private async snapshot(repo: StorageRepo, commit: string): Promise<Snapshot> {
    const kept = this.snapshots.get(repo.path);
    if (kept?.commit === commit) {
      return kept;
    }
    const { capabilities } = await this.advertised(repo.path, 'git-upload-pack');
    const wants = ['ofs-delta', 'no-progress'].filter((capability) => capabilities.has(capability));
    const request = concat([
      pktLine(`want ${commit} ${[...wants, AGENT].join(' ')}\n`),
      ...(capabilities.has('shallow') ? [pktLine('deepen 1\n')] : []),
      flush(),
      pktLine('done\n'),
    ]);
    const answer = await this.call('POST', `${this.url(repo.path)}/git-upload-pack`, repo.path, {
      'Content-Type': 'application/x-git-upload-pack-request', Accept: 'application/x-git-upload-pack-result',
    }, request);
    const objects = await readServerPack(answer, this.name(repo.path));
    const made = objects.get(commit);
    if (made?.type !== 'commit') {
      throw new DriveError(Code.UNAVAILABLE, `${this.name(repo.path)} didn't send the commit ${commit}`);
    }
    const text = decoder.decode(made.bytes);
    const tree = /^tree ([0-9a-f]{40})$/m.exec(text)?.[1];
    const time = Number(/^committer .* (\d+) [+-]\d{4}$/m.exec(text)?.[1] ?? 0) * 1000;
    if (tree === undefined) {
      throw new DriveError(Code.UNAVAILABLE, `${this.name(repo.path)} sent a commit ${commit} with no tree`);
    }
    const snapshot: Snapshot = { commit, tree, time, trees: new Map(), blobs: new Map() };
    for (const [sha, { type, bytes }] of objects) {
      if (type === 'tree') {
        snapshot.trees.set(sha, parseTree(bytes, this.name(repo.path)));
      } else if (type === 'blob') {
        snapshot.blobs.set(sha, bytes);
      }
    }
    if (!snapshot.trees.has(tree)) {
      throw new DriveError(Code.UNAVAILABLE, `${this.name(repo.path)} didn't send the tree of ${commit}`);
    }
    this.snapshots.set(repo.path, snapshot);
    return snapshot;
  }

  // The refs and capabilities the repo advertises for the service
  private async advertised(path: string, service: 'git-upload-pack' | 'git-receive-pack'): Promise<Advertised> {
    const bytes = await this.call('GET', `${this.url(path)}/info/refs?service=${service}`, path, { Accept: `application/x-${service}-advertisement` });
    // The first line names the service, after its length's 4 digits, on a server that speaks the protocol
    if (decoder.decode(bytes.subarray(4, 4 + `# service=${service}`.length)) !== `# service=${service}`) {
      throw new RpcError(Code.FAILED_PRECONDITION, `${this.name(path)} isn't a repo the app can reach: the server doesn't speak git's smart HTTP protocol there`);
    }
    const { lines } = readPktLines(bytes, this.name(path));
    const advertised: Advertised = { refs: new Map(), peeled: new Map(), capabilities: new Set() };
    for (const [i, line] of lines.slice(1).entries()) {
      const [ref, capabilities] = line.split('\0');
      const [sha, name] = (ref ?? '').split(' ');
      if (i === 0) {
        for (const capability of (capabilities ?? '').split(' ').filter(Boolean)) {
          advertised.capabilities.add(capability);
          if (capability.startsWith('symref=HEAD:')) {
            advertised.head = capability.slice('symref=HEAD:'.length);
          }
        }
      }
      if (sha !== undefined && /^[0-9a-f]{40}$/.test(sha) && sha !== ZERO && name !== undefined) {
        if (name.endsWith('^{}')) {
          advertised.peeled.set(name.slice(0, -'^{}'.length), sha);
        } else {
          advertised.refs.set(name, sha);
        }
      }
    }
    return advertised;
  }

  private async call(method: 'GET' | 'POST', url: string, path: string, headers: Record<string, string>, body?: Uint8Array): Promise<Uint8Array> {
    if (!this.named(this.host)) {
      throw new RpcError(Code.PERMISSION_DENIED, `The app reaches only the git servers you name, and ${this.host} isn't one of them`);
    }
    if (gitServer(url) !== this.host) {
      throw new RpcError(Code.PERMISSION_DENIED, `The app reaches only ${this.host} for ${this.name(path)}, not ${url}`);
    }
    const token = this.session.token();
    // '' is the session's token for a server that hasn't asked for one
    const auth: Record<string, string> = token === undefined || token === '' ? {} : { Authorization: `Basic ${base64Encode(encoder.encode(token.includes(':') ? token : `${TOKEN_USER}:${token}`))}` };
    let response: Response;
    try {
      response = await this.fetch(url, { method, headers: { ...headers, ...auth }, redirect: 'error', ...(body !== undefined && { body: body as Uint8Array<ArrayBuffer> }) });
    } catch (err) {
      throw new DriveError(Code.UNAVAILABLE, `The app couldn't reach ${this.host}: ${messageOf(err)}. The server must be running, answer at the repo's URL with no redirect, and allow this app's origin (CORS).`);
    }
    if (response.status === 401) {
      if (token !== undefined) {
        this.session.refused(token);
      }
      throw new DriveError(Code.UNAUTHENTICATED, `${this.host} refused your token, or asks for one: give a new one to sync`);
    }
    if (response.status === 403) {
      throw new RpcError(Code.PERMISSION_DENIED, `Your token can't write ${this.name(path)}: give it the right to push to this repo`);
    }
    if (response.status === 404) {
      throw new RpcError(Code.NOT_FOUND, `There's no repo ${this.name(path)} that your token can see. Check the repo's URL, and that the token has access to it.`);
    }
    if (!response.ok) {
      throw new DriveError(Code.UNAVAILABLE, `${this.host} answered ${response.status} ${response.statusText} for ${this.name(path)}`.trimEnd());
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  private url(path: string): string {
    return `${this.host}/${path}`;
  }

  private name(path: string): string {
    return `${this.host}/${path}`;
  }
}

// The default branch's name: where HEAD points, where the server says, else main, master or the first branch
function defaultName({ refs, head }: Advertised): string {
  if (head?.startsWith('refs/heads/')) {
    return head.slice('refs/heads/'.length);
  }
  const branches = [...refs.keys()].filter((ref) => ref.startsWith('refs/heads/')).map((ref) => ref.slice('refs/heads/'.length));
  return ['main', 'master'].find((name) => branches.includes(name)) ?? branches.sort()[0] ?? 'main';
}

// What a commit builds: the trees and blobs the branch has, by SHA-1, and the objects to push
interface Building {
  trees: Map<string, GitTreeEntry[]>;
  blobs: Map<string, Uint8Array>;
  objects: PackObject[];
}

// The tree `tree` with `changes`, by their paths in it, or undefined once nothing is left in it.
// Only the trees the changes reach are new; the others keep their SHA-1s
async function writeTree(tree: string | undefined, changes: RepoChanges, building: Building): Promise<string | undefined> {
  const entries = new Map((tree === undefined ? [] : building.trees.get(tree) ?? []).map((entry) => [entry.name, entry]));
  const below = new Map<string, Map<string, Uint8Array | null>>();
  for (const [path, bytes] of changes) {
    const slash = path.indexOf('/');
    if (slash >= 0) {
      const folder = path.slice(0, slash);
      below.set(folder, (below.get(folder) ?? new Map()).set(path.slice(slash + 1), bytes));
    } else if (bytes === null) {
      entries.delete(path);
    } else {
      const object: PackObject = { type: 'blob', bytes };
      const sha = await objectSha(object);
      if (!building.blobs.has(sha)) {
        building.blobs.set(sha, bytes);
        building.objects.push(object);
      }
      const mode = entries.get(path)?.mode;
      entries.set(path, { mode: mode !== undefined && FILE_MODES.has(mode) ? mode : FILE_MODE, name: path, sha });
    }
  }
  for (const [folder, inside] of below) {
    const was = entries.get(folder);
    const sha = await writeTree(was?.mode === TREE_MODE ? was.sha : undefined, inside, building);
    if (sha === undefined) {
      entries.delete(folder);
    } else {
      entries.set(folder, { mode: TREE_MODE, name: folder, sha });
    }
  }
  if (entries.size === 0) {
    return undefined;
  }
  const sorted = [...entries.values()].sort(gitOrder);
  const object: PackObject = { type: 'tree', bytes: treeBytes(sorted) };
  const sha = await objectSha(object);
  if (!building.trees.has(sha)) {
    building.trees.set(sha, sorted);
    building.objects.push(object);
  }
  return sha;
}

// The empty tree, for a commit that leaves nothing
async function emptyTree(trees: Map<string, GitTreeEntry[]>, objects: PackObject[]): Promise<string> {
  const object: PackObject = { type: 'tree', bytes: new Uint8Array() };
  const sha = await objectSha(object);
  if (!trees.has(sha)) {
    trees.set(sha, []);
    objects.push(object);
  }
  return sha;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
