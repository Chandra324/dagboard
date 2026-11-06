// Git sources: a repo on GitHub or GitLab, read at a pinned commit through the
// hosts' own APIs, as ReadSource reads one (read-source.ts, git-hosts.ts), and imported into a
// workspace's store of its own, in memory, as a sandbox's is. The commit is kept in the
// browser workspace's git objects (git-objects.ts), so the source opens again without
// asking the host, until no source is at it. Its namespace is its canonical URI (publishedNamespace).
//
// A repo on GitHub or GitLab is read-write at a branch the user's token for its host may push to,
// as the host says when the source is added and again on each read: each save commits on
// top of the source's commit, and pushes to the branch (git-saves.ts). It's read-only without a
// token, at a tag or a commit, or where the token may not push.
//
// A private repo is read with the user's own token for its host, which the window gives the
// monoserver (store/repo/repos.ts): the app asks with no token first, and sends the token only once
// the host says it has no public repo of that name. Its record says it's private, so its reads send
// the token from then on. Its pinned commits ride in bundles as a public repo's do.
//
// A repo on a git server the user names by its URL, such as Gitea, Forgejo or `git
// http-backend`, is a git source too, read over git's smart HTTP protocol with the server's own
// token, or none (store/repo/server.ts), and kept in the git objects as a host's repo is. Adding
// one names the server, which the server's client calls only then. A server's URL isn't the same
// for everyone, as `localhost` shows, so its source isn't published: it has a local name, as a
// folder's has, and no dagboard pins its commits. It opens as a folder named by its URL, and its
// review lists no commit messages, since the protocol compares none without the history.
//
// A repo's code came from outside the app, so a git source is untrusted: its bricks run in
// runtime hosts of its own, which also read the metadata of the bricks whose metadata the
// repo doesn't keep in `.dagboard/bricks/`, and close with it. They put the library's package at
// the commit on their import path, so its bricks import its other modules, such as helpers. A review reads the ref's newest
// commit and answers what it changes, file by file, for the user: the app reads it only
// once the user applies it, which pins it, from the commit the review kept. The commits that
// dagboards pin open from the git objects too (pinned.ts), in hosts of their own. Its record's
// details are where it is:
//
//   {"repo": {"host", "path"}, "ref": "<the ref the user asked for, or the default branch's name>", "commit": "<the pinned commit's sha>", "private"?: true,
//    "base"?: "<the repo's commit the saves not pushed yet start on, those of rebase with it>", "rebase"?: "<the saves not pushed yet that an update left behind>"}
//   {"server": {"host": "<the server's origin>", "path": "<the repo's URL path>"}, "ref", "commit"}, for a repo on a git server

import type { JsonObject } from '@bufbuild/protobuf';
import { hostedRepo, isRef, type BundleOrigin, type HostedRepo, type SourceRead } from '@microquant/contracts/bundles';
import type { PyprojectLibrary } from '@microquant/contracts/repo-layout';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { DAGBOARD_TYPE } from '@microquant/contracts/names';
import { gitServer, type GitServer, type ShareCheck } from '@microquant/contracts/storage';
import type { PackageFile } from '@microquant/contracts/runtime-worker';
import { FunctionMetadataSchema, type FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import {
  isCommit, parseVersionTag, publishedNamespace, type AddSourceRequest, type GitBrickVersion, type GitVersionReview, type GitVersions, type SourceFileChange,
} from '@microquant/contracts/sources';
import { unzip, zip } from '../bundles/files.ts';
import { isPublicRepo, readVersions, type GitHostsOptions, type GitTree } from '../bundles/git-hosts.ts';
import { pushBranch } from '../bundles/git-push.ts';
import { decode, LOCK, metadataPath, modulePath, PYPROJECT, readMetadataFile, readPyproject } from '../bundles/repo.ts';
import { toGatewayJson } from '../protojson.ts';
import { isObject } from '../json.ts';
import { ObjectStore } from '../store/object-store.ts';
import { EmptyDriver, OverlayDriver } from '../store/overlay.ts';
import { appLibraries, changes, openBundle, outOfSync, type BundledSourceOptions } from './bundled.ts';
import type { LocatedSource, SourceConnection, SourceDriver, SourceEvents, SourceRecord, SourceReview } from './driver.ts';
import { LOCAL_AUTHOR } from './git-format.ts';
import { GitObjects, otherFiles, type PickFiles } from './git-objects.ts';
import { detailsOf, GitSaves, PushRights, rebaseSaves, type GitSourceAt } from './git-saves.ts';
import { readPins, type Pin } from './pinned.ts';
import {
  isNotAWorkspace, lockedEnvironment, notAWorkspace, rDescriptionPaths, readRLibraries, type LockedEnvironment, type RLibraryNeeds,
} from './workspace-files.ts';

export interface GitSourcesOptions extends BundledSourceOptions {
  /** The git hosts' fetch and API roots. Default: the global fetch, and the hosts' own APIs. */
  git?: GitHostsOptions;
  /** The clock for when the app read a source. */
  now?: () => Date;
  /**
   * The user's token for a repo, which the window gave, for its private repos: the repo's own, kept
   * for that source alone, or else the host's. Default: none.
   */
  tokens?: (repo: HostedRepo) => string | undefined;
  /** The git servers' clients, with the tokens the window gave (store/repo/repos.ts). Default: none, and no source on a server. */
  servers?: GitServers;
  /** How long a source's saves wait for the next one, which make one commit. Default: BATCH. */
  saveBatch?: number;
}

/** The git servers a source may be on, as Repos reaches them. */
interface GitServers {
  /** Lets the server's client call it, since the user named it. */
  name(host: GitServer): void;
  server(host: GitServer): { tree(path: string, ref?: string): Promise<GitTree> };
}

/** A repo on a git server by its URL: the server's origin, and the repo's path there. */
interface ServerRepo {
  host: GitServer;
  path: string;
}

export class GitSources implements SourceDriver {
  readonly kind = 'git';
  readonly untrusted = true;
  private readonly bundled: BundledSourceOptions;
  private readonly git?: GitHostsOptions;
  private readonly now: () => Date;
  private readonly tokens: (repo: HostedRepo) => string | undefined;
  private readonly servers?: GitServers;
  private readonly rights: PushRights;
  private readonly saveBatch?: number;
  private readonly options: GitSourcesOptions;
  // Each workspace's git objects, and those of a store of this driver's own, for a call without one
  private readonly objects = new WeakMap<ObjectStore, GitObjects>();
  private own?: ObjectStore;

  constructor(options: GitSourcesOptions) {
    const { git, now = () => new Date(), tokens = () => undefined, servers, saveBatch, ...bundled } = options;
    this.options = options;
    this.bundled = bundled;
    this.git = git;
    this.now = now;
    this.tokens = tokens;
    this.servers = servers;
    this.rights = new PushRights(git, () => this.now().getTime());
    this.saveBatch = saveBatch;
  }

  /** A driver of the same repos and tokens, whose sources and pinned commits open in the hosts `hosts` gives. */
  onHosts(hosts: BundledSourceOptions['hosts']): GitSources {
    return new GitSources({ ...this.options, hosts });
  }

  /**
   * The repo a request names, at its ref, or its default branch: INVALID_ARGUMENT for a URL that
   * isn't a repo's on GitHub or GitLab, or on a git server the app can reach, or a ref that can't
   * be one, FAILED_PRECONDITION, with NOT_A_WORKSPACE, for a repo that isn't a dagboard
   * workspace, and FAILED_PRECONDITION for one of a newer format, and as ReadSource rejects one.
   * The commit read is kept in the workspace's git objects, a dry run's too, until a collect
   * finds no source at it.
   */
  async locate({ repo: url, ref }: AddSourceRequest, workspace?: ObjectStore): Promise<LocatedSource> {
    const repo = url === undefined ? undefined : hostedRepo(url);
    const server = url === undefined || repo !== undefined || this.servers === undefined ? undefined : serverRepo(url);
    if (repo === undefined && server === undefined) {
      throw new RpcError(
        Code.INVALID_ARGUMENT,
        `${url === undefined ? 'A git source' : JSON.stringify(url)} isn't a repo on GitHub or GitLab${this.servers === undefined ? '' : ', or on a git server at an https:// URL or on this device'}: give its URL, such as https://github.com/<owner>/<repo>`,
      );
    }
    if (ref !== undefined && !isRef(ref)) {
      throw new RpcError(Code.INVALID_ARGUMENT, `${JSON.stringify(ref)} can't name a branch, tag or commit`);
    }
    if (server !== undefined) {
      return this.locateOnServer(server, ref, workspace);
    }
    const objects = this.objectsOf(workspace);
    const hosted = repo!;
    const { value: read, token } = await workspaceRead(
      `${hosted.host}/${hosted.path}`, () => this.readable(hosted, undefined, (given) => objects.fetch(hosted, ref, undefined, given, { also: rDescriptionPaths })),
    );
    const { commit, ref: name } = gitOrigin(read);
    const { name: library, packages, requiresEnvironment, locked } = workspaceOf(read.bundle);
    const rLibraries = await rLibrariesOf(read.also);
    const pushes = this.tokens(hosted);
    const writable = await this.rights.may(hosted, name, pushes).catch(() => false);
    return {
      library, packages, ...(requiresEnvironment !== undefined && { requiresEnvironment }), ...(locked !== undefined && { locked }),
      ...(rLibraries.length > 0 && { rLibraries }), uri: publishedNamespace(hosted), title: hosted.path,
      location: `https://${hosted.host}/${hosted.path} at ${name}${token === undefined ? '' : ', a private repo'}`, writable,
      ...(!writable && {
        readOnly: pushes === undefined
          ? `The app saves to a repo only with your ${hosted.host} token`
          : `Your ${hosted.host} token may not push to ${name} of ${hosted.path}, or ${name} isn't a branch`,
      }),
      details: { repo: { host: hosted.host, path: hosted.path }, ref: name, commit, ...(token !== undefined && { private: true }) },
    };
  }

  // A repo on a git server, at its ref, or its default branch, which the user names here
  private async locateOnServer(server: ServerRepo, ref: string | undefined, workspace?: ObjectStore): Promise<LocatedSource> {
    this.servers!.name(server.host);
    const { tree, read } = await workspaceRead(serverName(server), () => this.readServer(this.objectsOf(workspace), server, ref, undefined, rDescriptionPaths));
    const { name: library, packages, requiresEnvironment, locked } = workspaceOf(read.bundle);
    const rLibraries = await rLibrariesOf(read.also);
    return {
      library, packages, ...(requiresEnvironment !== undefined && { requiresEnvironment }), ...(locked !== undefined && { locked }),
      ...(rLibraries.length > 0 && { rLibraries }), title: server.path.replace(/\.git$/, ''), location: `${serverName(server)} at ${tree.ref}`, writable: false,
      details: { server: { host: server.host, path: server.path }, ref: tree.ref, commit: tree.commit },
    };
  }

  // What the app reads of a repo on a git server at `ref`, from the git objects for a commit they
  // keep, else the server, with the commits since `since`, which the server lists none of, and the
  // files `also` picks, as GitObjects.fetch() reads them
  private async readServer(
    objects: GitObjects, server: ServerRepo, ref: string | undefined, since?: string, also?: PickFiles,
  ): Promise<{ tree: Pick<GitTree, 'ref' | 'commit'>; read: Omit<SourceRead, 'origin'> & { also?: Map<string, Uint8Array> } }> {
    if (ref !== undefined && isCommit(ref) && since === undefined) {
      const kept = await objects.files(ref);
      if (kept !== undefined && (also === undefined || also((await objects.paths(ref)) ?? []).length === 0)) {
        return { tree: { ref, commit: ref }, read: { bundle: zip(kept.files), skipped: kept.skipped, ...(also !== undefined && { also: new Map() }) } };
      }
    }
    if (this.servers === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, `This app can't read ${serverName(server)}, a repo on a git server`);
    }
    const tree = await this.servers.server(server.host).tree(server.path, ref);
    return { tree, read: { ...(await objects.read(serverName(server), tree, since)), ...(also !== undefined && { also: await otherFiles(tree, also) }) } };
  }

  /**
   * Reads the source at its pinned commit, from the workspace's git objects, or the host when they
   * don't keep it, into a store of its own, with hosts of its own, with the saves an update left
   * behind on top of it, and commits and pushes the saves into it while the user may push to its
   * branch, which tell `events` where the source is then. Rejects as ReadSource and Import do.
   */
  async open(record: SourceRecord, workspace?: ObjectStore, events?: SourceEvents): Promise<SourceConnection> {
    const server = serverDetails(record);
    if (server !== undefined) {
      return this.openOnServer(server, workspace);
    }
    const objects = this.objectsOf(workspace);
    const at = await rebaseSaves(objects, details(record));
    if (at.rebase !== details(record).rebase) {
      events?.moved(detailsOf(at));
    }
    const { repo, ref, commit, hidden } = at;
    // A commit kept is read from the git objects, with no token
    const { value: read } = await this.readable(repo, hidden, (token) => objects.fetch(repo, commit, undefined, token));
    const lastRead = this.now().toISOString();
    const { store, hosts, samples, repoFiles, close } = await openBundle(read.bundle, this.bundled, packageFiles(unzip(read.bundle)));
    // The access the host last said the user has, as the record keeps it until then
    let found = record.access;
    const saves = new GitSaves({
      at, library: record.library, objects, store, repoFiles, git: this.git, token: () => this.tokens(repo),
      writable: () => found === 'read-write', moved: (moved) => events?.moved(detailsOf(moved)), batch: this.saveBatch,
    });
    try {
      await saves.start();
    } catch (err) {
      saves.close();
      close();
      throw err;
    }
    return {
      store, hosts, samples,
      get origin(): BundleOrigin {
        return { kind: 'git', repo, ref, commit: saves.where.commit };
      },
      status: async () => {
        const may = await this.rights.may(repo, ref, this.tokens(repo)).catch(() => undefined);
        if (may !== undefined) {
          found = may ? 'read-write' : 'read-only';
        }
        saves.retry();
        const { error } = saves;
        return {
          writable: found === 'read-write', ...(may !== undefined && { access: found }), lastRead, version: saves.where.commit,
          ...(found === 'read-write' && { pushesTo: ref }), ...(error !== undefined && { error }),
        };
      },
      review: async () => {
        // What the repo has beside its commit the saves not pushed yet start on
        const { commit: at, base } = saves.where;
        const from = base ?? at;
        const kept = base === undefined ? undefined : await objects.files(base);
        // The files as the saves left them, whose versions the update keeps
        const saved = base === undefined ? undefined : await objects.files(at);
        return this.review(objects, repo, ref, from, kept === undefined ? read.bundle : zip(kept.files), hidden, saved?.files);
      },
      // The repo's branch the saves are pushed to, at the commit pushed last, once the saves made
      // so far are pushed where they can be. Saves not pushed yet aren't in the repo, so its link
      // waits for them
      share: async (dagboard): Promise<ShareCheck> => {
        await saves.flush().catch(() => {});
        const { commit, base } = saves.where;
        const has = await store.get(DAGBOARD_TYPE, dagboard).then(({ object }) => object !== null, () => false);
        return {
          where: 'repo', repo: { host: repo.host, path: repo.path, branch: ref }, access: 'granted', saved: has && base === undefined, commit: base ?? commit,
        };
      },
      close: () => {
        void saves.flush().catch(() => {}).finally(() => {
          saves.close();
          close();
        });
      },
    };
  }

  // A source on a git server, at its pinned commit, which names the server, since the user added it
  private async openOnServer({ server, ref, commit }: { server: ServerRepo; ref: string; commit: string }, workspace?: ObjectStore): Promise<SourceConnection> {
    this.servers?.name(server.host);
    const objects = this.objectsOf(workspace);
    const { read } = await this.readServer(objects, server, commit);
    const lastRead = this.now().toISOString();
    const { store, hosts, samples, close } = await openBundle(read.bundle, this.bundled, packageFiles(unzip(read.bundle)));
    return {
      store, origin: { kind: 'folder', name: serverName(server) }, hosts, samples,
      status: async () => ({ writable: false, lastRead, version: commit }),
      review: async () => {
        const { tree, read: newest } = await this.readServer(objects, server, ref, commit);
        if (tree.commit === commit) {
          return { from: commit, to: commit, commits: [], files: [], skipped: newest.skipped };
        }
        const [before, after] = [unzip(read.bundle), unzip(newest.bundle)];
        return {
          from: commit, to: tree.commit, commits: newest.commits ?? [], files: changes(before, after), skipped: newest.skipped,
          outOfSync: await outOfSync(before, after, appLibraries(this.bundled)),
        };
      },
      close,
    };
  }

  /** The details that open the source at another commit. INVALID_ARGUMENT for a version that isn't a commit's full sha. */
  pin(record: SourceRecord, version: string): JsonObject {
    if (!isCommit(version)) {
      throw new RpcError(Code.INVALID_ARGUMENT, `${JSON.stringify(version)} isn't a commit's full sha, which a review of ${record.title} answers`);
    }
    const server = serverDetails(record);
    if (server !== undefined) {
      return { server: { ...server.server }, ref: server.ref, commit: version };
    }
    const at = details(record);
    // The saves not pushed yet go on top of the version, as the source opens at it
    const saves = at.base === undefined || at.rebase !== undefined ? at : { ...at, rebase: at.commit };
    return detailsOf({ ...saves, commit: version });
  }

  /**
   * Opens a commit that a dagboard pins, from the workspace's git objects, or the host when they
   * don't keep it, as open() opens a source. Rejects as ReadSource and Import do.
   */
  async openPinned({ repo: namespace, commit, tag }: Pin, workspace?: ObjectStore): Promise<SourceConnection> {
    const repo = hostedRepo(`https://${namespace}`);
    if (repo === undefined) {
      throw new Error(`${namespace} isn't a repo on GitHub or GitLab`);
    }
    const objects = this.objectsOf(workspace);
    // A commit a bundle's pack gave is read as it came, which the user trusted with the bundle
    const { value: read } = await this.readable(repo, undefined, (token) => objects.fetch(repo, commit, undefined, token, { packed: true }));
    const files = unzip(read.bundle);
    const { store, hosts, close } = await openBundle(read.bundle, this.bundled, packageFiles(files));
    const origin: BundleOrigin = { kind: 'git', repo, ref: tag ?? commit, commit };
    const library = readPyproject(decode(PYPROJECT, files.get(PYPROJECT)!)).name;
    return { store, origin, hosts, library, status: async () => ({ writable: false, version: commit }), close };
  }

  /**
   * Drops the git objects of the commits no git source is at and no dagboard pins, but those read
   * in the last hour, as a review's.
   */
  async collect(records: SourceRecord[], workspace: ObjectStore): Promise<void> {
    const pinned = (await readPins(workspace)).map(({ pin: { commit } }) => commit);
    // A source's commit, and the saves not pushed yet and the commit they start on
    await this.objectsOf(workspace).collect([...records.flatMap((record) =>
      [record.details?.commit, record.details?.base, record.details?.rebase].filter((commit) => typeof commit === 'string')), ...pinned]);
  }

  /**
   * Commits a brick's new code on top of a pinned commit the workspace keeps: the brick at
   * `path`, a module path, in the library's package, on the local branch the commit is on, or a new
   * one named after the library and the dagboard. Rejects with NOT_FOUND for a commit the workspace
   * doesn't keep, or a brick it hasn't.
   */
  async commitPinned(
    { repo, commit }: Pin, { path, code, dagboard, message }: { path: string; code: string; dagboard: string; message?: string }, workspace?: ObjectStore,
  ): Promise<{ commit: string; branch: string }> {
    const objects = this.objectsOf(workspace);
    const [kept, read] = [await objects.commit(commit), await objects.files(commit, { packed: true })];
    if (kept === undefined || read === undefined) {
      throw new RpcError(Code.NOT_FOUND, `The workspace doesn't keep ${repo} at ${commit}`);
    }
    const { name: library } = readPyproject(decode(PYPROJECT, read.files.get(PYPROJECT)!));
    const file = `${library}/${modulePath(path)}.py`;
    if (!read.files.has(file)) {
      throw new RpcError(Code.NOT_FOUND, `${repo} at ${commit} has no brick ${path}`);
    }
    const branch = kept.local?.branch ?? branchName(library, dagboard);
    const made = await objects.commitFiles(commit, new Map([[file, new TextEncoder().encode(code)]]), { branch, message: message ?? `Change ${path}` });
    return { commit: made, branch };
  }

  /**
   * A git library's version tags, as its host lists them, and its default branch's head,
   * with the base of each of `local`, the user's commits, whose chain the workspace keeps.
   */
  async versions(namespace: string, local: string[] = [], workspace?: ObjectStore): Promise<GitVersions> {
    const repo = repoOf(namespace);
    const { tags, head } = (await this.readable(repo, undefined, (token) => readVersions(repo, this.git, token))).value;
    const objects = this.objectsOf(workspace);
    const bases: Record<string, string> = {};
    for (const commit of local) {
      const base = await this.localBase(objects, commit);
      if (base !== undefined) {
        bases[commit] = base;
      }
    }
    return { repo: publishedNamespace(repo), tags: tags.filter(({ name }) => parseVersionTag(name) !== undefined), head, ...(local.length > 0 && { bases }) };
  }

  /**
   * What commit `to` changes from `from`, file by file, with the commits between them and `bricks`'
   * metadata at both, as the repo keeps it. For a `from` of the user's, the host
   * compares `to` with its base, and the review has the user's changes from the base, which `to`
   * leaves out, and rejects with FAILED_PRECONDITION for one, `local`, whose chain it doesn't keep.
   * The workspace's git objects keep `to` for an hour, as a review's newest commit, and the app runs
   * none of its code.
   */
  async reviewVersion(namespace: string, from: string, to: string, bricks: string[], workspace?: ObjectStore, local = false): Promise<GitVersionReview> {
    const repo = repoOf(namespace);
    const objects = this.objectsOf(workspace);
    const fetch = async (ref: string, since?: string) =>
      (await this.readable(repo, undefined, (token) => objects.fetch(repo, ref, since, token))).value;
    const at = async (commit: string) => (await objects.files(commit))?.files ?? unzip((await fetch(commit)).bundle);
    const base = await this.localBase(objects, from);
    if (local && base === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, `The workspace doesn't keep the commit your change ${from.slice(0, 7)} starts on, so the host can't compare it with other versions`);
    }
    const since = base ?? from;
    const [before, start] = [await at(from), base === undefined ? undefined : await at(base)];
    const read = to === since ? undefined : await fetch(to, since);
    const after = read !== undefined ? unzip(read.bundle) : (start ?? before);
    return {
      repo: publishedNamespace(repo), from, to, commits: read?.commits ?? [], files: changes(start ?? before, after), skipped: read?.skipped ?? [],
      bricks: await Promise.all(bricks.map((path) => brickVersion(path, before, after))),
      ...(base !== undefined && { local: { base, files: changes(start!, before) } }),
    };
  }

  // The repo's commit that the user's commit `commit` starts on, or undefined for one of the repo's
  // own, or one whose chain of the user's commits the workspace doesn't keep
  private async localBase(objects: GitObjects, commit: string): Promise<string | undefined> {
    if ((await objects.commit(commit))?.local === undefined) {
      return undefined;
    }
    try {
      return (await objects.localCommits(commit)).base;
    } catch (error) {
      if (error instanceof RpcError && error.code === Code.NOT_FOUND) {
        return undefined;
      }
      throw error;
    }
  }

  /**
   * The user's commits that a pinned commit is the last of, back to the repo's commit they
   * start on, and with a token, pushes them to `to`, a repo of the user's on GitHub, on a branch
   * named as their local branch, and keeps the commit pushed. Rejects with NOT_FOUND for a commit
   * the workspace doesn't keep, FAILED_PRECONDITION for one of the repo's own, and as pushBranch() does.
   */
  async publishPinned(
    { commit }: Pin, { to, token }: { to: HostedRepo; token?: string }, workspace?: ObjectStore,
  ): Promise<{ base: string; branch?: string; messages: string[]; pushed?: string }> {
    const objects = this.objectsOf(workspace);
    const { base, branch, commits } = await objects.localCommits(commit);
    const messages = commits.map(({ commit: { local } }) => local.message);
    if (token === undefined) {
      return { base, ...(branch !== undefined && { branch }), messages };
    }
    if (branch === undefined) {
      throw new RpcError(Code.FAILED_PRECONDITION, `${commit} is the repo's own commit, with no change of yours to publish`);
    }
    if (to.host !== 'github.com') {
      throw new RpcError(Code.UNIMPLEMENTED, `The app publishes your changes to GitHub alone for now, not to ${to.host}`);
    }
    const sent = [];
    for (const { sha, commit: { tree, local }, files } of commits) {
      const changed = new Map<string, { mode: string; bytes: Uint8Array } | null>();
      for (const [path, entry] of files) {
        const bytes = entry === null ? undefined : await objects.blob(entry.sha);
        if (entry !== null && bytes === undefined) {
          throw new RpcError(Code.DATA_LOSS, `The workspace doesn't keep ${path} of your commit ${sha}`);
        }
        changed.set(path, entry === null ? null : { mode: entry.mode, bytes: bytes! });
      }
      sent.push({ message: `${local.message}\n`, time: new Date(local.time), tree, files: changed });
    }
    const pushed = await pushBranch(to, { base, branch, commits: sent, author: LOCAL_AUTHOR, token }, this.git);
    await objects.keepPushed(commit, pushed, publishedNamespace(to));
    return { base, branch, messages, pushed };
  }

  // The ref's newest commit, kept until the user applies it, the commits since `from`, and the
  // files they change, from what the app read at `from`, with the dagboards they'd put out of sync.
  // Of those, the files that the saves not pushed yet change too, `saved` being the files as they
  // left them, are the user's after the update, as its rebase writes them over: each says so, with
  // its diff from the user's version
  private async review(
    objects: GitObjects, repo: HostedRepo, ref: string, from: string, bundle: Uint8Array, hidden: boolean, saved?: Map<string, Uint8Array>,
  ): Promise<SourceReview> {
    const { value: read } = await this.readable(repo, hidden, (token) => objects.fetch(repo, ref, from, token));
    const to = gitOrigin(read).commit;
    if (to === from) {
      return { from, to, commits: [], files: [], skipped: read.skipped };
    }
    const [before, after] = [unzip(bundle), unzip(read.bundle)];
    return {
      from, to, commits: read.commits ?? [], files: saved === undefined ? changes(before, after) : keptChanges(before, after, saved), skipped: read.skipped,
      outOfSync: await outOfSync(before, after, appLibraries(this.bundled)),
    };
  }

  /**
   * `read` of the repo, and the token it sent, if any: the user's for the repo, its own or
   * the host's, where the record says the repo is private, `hidden`, and else none, unless
   * the host has no public repo of that name, as for a repo its owner made private after the user
   * added it. UNAUTHENTICATED for a
   * private repo the window gave no token for, unless what's read is a commit the git objects keep.
   */
  private async readable<T>(repo: HostedRepo, hidden: boolean | undefined, read: (token?: string) => Promise<T>): Promise<{ value: T; token?: string }> {
    const token = this.tokens(repo);
    if (hidden === true && token !== undefined) {
      return { value: await read(token), token };
    }
    try {
      // A commit the git objects keep needs no token
      return { value: await read() };
    } catch (error) {
      if (!(error instanceof RpcError && error.code === Code.NOT_FOUND)) {
        throw error;
      }
      if (hidden === true) {
        throw new RpcError(Code.UNAUTHENTICATED, `${repo.host}/${repo.path} is a private repo: give your ${repo.host} token to read it`);
      }
      // A repo the host has no public one of, which the user's token may read, as one made private
      // since the source was added, whose record says nothing of it
      if (token !== undefined && !(await isPublicRepo(repo, this.git))) {
        return { value: await read(token), token };
      }
      throw error;
    }
  }

  private objectsOf(workspace?: ObjectStore): GitObjects {
    const store = workspace ?? (this.own ??= new ObjectStore({ driver: new OverlayDriver(new EmptyDriver()), persist: async () => false }));
    let objects = this.objects.get(store);
    if (objects === undefined) {
      objects = new GitObjects(store, { ...(this.git !== undefined && { git: this.git }), now: this.now });
      this.objects.set(store, objects);
    }
    return objects;
  }
}

// A repo on GitHub or GitLab, by its namespace
function repoOf(namespace: string): HostedRepo {
  const repo = hostedRepo(`https://${namespace}`);
  if (repo === undefined) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${JSON.stringify(namespace)} isn't a repo on GitHub or GitLab, <host>/<owner>/<repo>`);
  }
  return repo;
}

// The library's package at a commit, its Python files, helpers included, which the hosts its
// bricks run in put on their import path, so a brick imports its library's other modules,
// and its pyproject.toml, whose [tool.bricks] packages its bricks may import. Each commit
// runs in hosts of its own, so the package keeps its name there.
function packageFiles(files: Map<string, Uint8Array>): PackageFile[] {
  const pyproject = files.get(PYPROJECT);
  const library = pyproject === undefined ? undefined : readPyproject(decode(PYPROJECT, pyproject)).name;
  return library === undefined ? [] : [...files]
    .filter(([path]) => path === PYPROJECT || (path.startsWith(`${library}/`) && path.endsWith('.py')))
    .map(([path, data]) => ({ path, data }));
}

// A brick at two commits, by its module path, with the metadata each keeps for its code there
async function brickVersion(path: string, before: Map<string, Uint8Array>, after: Map<string, Uint8Array>): Promise<GitBrickVersion> {
  const [was, now] = await Promise.all([keptMetadata(path, before), keptMetadata(path, after)]);
  return { path, present: now.present, ...(was.metadata !== undefined && { before: was.metadata }), ...(now.metadata !== undefined && { after: now.metadata }) };
}

async function keptMetadata(path: string, files: Map<string, Uint8Array>): Promise<{ present: boolean; metadata?: FunctionMetadataJson }> {
  const pyproject = files.get(PYPROJECT);
  const code = pyproject === undefined ? undefined : files.get(`${readPyproject(decode(PYPROJECT, pyproject)).name}/${modulePath(path)}.py`);
  if (code === undefined) {
    return { present: false };
  }
  const metadata = await readMetadataFile(files.get(metadataPath(path)), new TextDecoder().decode(code));
  return { present: true, ...(metadata !== undefined && { metadata: toGatewayJson(FunctionMetadataSchema, metadata) as FunctionMetadataJson }) };
}

// A local branch's name, after the library and the dagboard, `<library>-<title>` in lower case,
// with `-` for each run of other characters than letters and digits, which git takes in a branch's
// name. Letters, their marks and digits in any script stay, so that titles such as `Отчёт` and `Анализ` give
// branches of their own, and composed, so that a title's two spellings of `é` give one
const branchName = (library: string, dagboard: string): string =>
  `${library}-${dagboard}`.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/gu, '') || 'local';

const gitOrigin = ({ origin }: SourceRead): Extract<BundleOrigin, { kind: 'git' }> => {
  if (origin.kind !== 'git') {
    throw new Error(`a git source was read as a ${origin.kind}`);
  }
  return origin;
};

// A repo on a git server that a URL names, such as https://git.example.com/ada/dagboards.git
function serverRepo(url: string): ServerRepo | undefined {
  const host = gitServer(url);
  if (host === undefined) {
    return undefined;
  }
  const path = new URL(url.trim()).pathname.replace(/^\/+|\/+$/g, '');
  return /^[\w.~-]+(\/[\w.~-]+)*$/.test(path) && !path.split('/').some((part) => part === '.' || part === '..') ? { host, path } : undefined;
}

// A repo on a git server's name, its URL
const serverName = ({ host, path }: ServerRepo): string => `${host}/${path}`;

// Where a source on a git server is, from its record, or undefined for a source on GitHub or GitLab
function serverDetails(record: SourceRecord): { server: ServerRepo; ref: string; commit: string } | undefined {
  const { server, ref, commit } = record.details ?? {};
  if (server === undefined) {
    return undefined;
  }
  const repo = isObject(server) && typeof server.host === 'string' && typeof server.path === 'string' ? serverRepo(`${server.host}/${server.path}`) : undefined;
  if (repo === undefined || !isObject(server) || repo.host !== server.host || typeof ref !== 'string' || typeof commit !== 'string' || !isCommit(commit)) {
    throw new Error(`the app's record of ${record.title} doesn't say which repo and commit it is: remove it, and add it again`);
  }
  return { server: repo, ref, commit };
}

// Where a git source's record says it is, whether the repo is private, which `hidden` says, and the
// saves not pushed yet
function details(record: SourceRecord): GitSourceAt {
  const { repo, ref, commit, base, rebase } = record.details ?? {};
  const host = isObject(repo) ? repo.host : undefined;
  const path = isObject(repo) ? repo.path : undefined;
  const sha = (value: unknown) => value === undefined || (typeof value === 'string' && isCommit(value));
  if ((host !== 'github.com' && host !== 'gitlab.com') || typeof path !== 'string' || typeof ref !== 'string' || typeof commit !== 'string' || !isCommit(commit)
    || !sha(base) || !sha(rebase)) {
    throw new Error(`the app's record of ${record.title} doesn't say which repo and commit it is: remove it, and add it again`);
  }
  return {
    repo: { host, path }, ref, commit, ...(base !== undefined && { base: base as string }), ...(rebase !== undefined && { rebase: rebase as string }),
    hidden: record.details?.private === true,
  };
}

// The files `after` changes from `before`, where those the user's saves, `saved`, change too from
// `before` are marked kept, each with its change and diff from the user's version to `after`'s, or
// left out where the user's is `after`'s already
function keptChanges(before: Map<string, Uint8Array>, after: Map<string, Uint8Array>, saved: Map<string, Uint8Array>): SourceFileChange[] {
  const theirs = changes(before, after);
  const yours = new Set(changes(before, saved).map(({ path }) => path));
  const fromYours = new Map(changes(saved, after).map((file) => [file.path, file]));
  return theirs.flatMap((file) => {
    if (!yours.has(file.path)) {
      return [file];
    }
    const kept = fromYours.get(file.path);
    return kept === undefined ? [] : [{ ...kept, kept: true }];
  });
}

// What a repo's read answers, refusing one that isn't a dagboard workspace, by its name, as adding a
// source does: the read itself refuses only a repo with no pyproject.toml that names a library
async function workspaceRead<T>(name: string, read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (err) {
    throw isNotAWorkspace(err)
      ? notAWorkspace('repo', name, { why: `${name} has no ${PYPROJECT} with a [tool.bricks] table, which names the library its Logic Bricks are` })
      : err;
  }
}

// What a repo's R libraries require, from their DESCRIPTIONs, as GitObjects.fetch() read them beside its bundle
const rLibrariesOf = (files: Map<string, Uint8Array> | undefined): Promise<RLibraryNeeds[]> =>
  readRLibraries([...(files?.keys() ?? [])].sort(), async (path) => files?.get(path));

// What a repo's bundle says of its library, and of the environment its lock says it was made in.
// Throws FAILED_PRECONDITION for a lock of a newer format than the app reads
function workspaceOf(bundle: Uint8Array): PyprojectLibrary & { locked?: LockedEnvironment } {
  const files = unzip(bundle);
  const library = readPyproject(decode(PYPROJECT, files.get(PYPROJECT)!));
  const locked = lockedEnvironment(files.get(LOCK), (err) =>
    new RpcError(Code.FAILED_PRECONDITION, `This repo keeps a workspace of a newer release of the app, which this one can't read: ${err.message}`));
  return { ...library, ...(locked !== undefined && { locked }) };
}
