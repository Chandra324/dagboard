// The workspace's git objects as the browser workspace's store keeps them (git-objects.ts): the
// types and ids of their objects, the records of the commits and local branches, and GitStore, which
// reads them back, each checked to be the record it names.

import type { JsonObject } from '@bufbuild/protobuf';
import { base64Decode } from '@bufbuild/protobuf/wire';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { compare } from '../bundles/files.ts';
import { isObject } from '../json.ts';
import type { ObjectStore } from '../store/object-store.ts';
import type { CommitFields, GitTreeEntry } from './git-format.ts';

/** The type of the objects the blobs are kept in, each under its SHA-1. */
export const BLOB_TYPE = 'google.protobuf.BytesValue';
/** The type of the objects the trees and commits are kept in. */
export const GIT_TYPE = 'google.protobuf.Struct';

/** The prefix of a tree's id, before its SHA-1. */
export const TREE = 'git/tree/';
/** The prefix of a commit's id, before its SHA-1. */
export const COMMIT = 'git/commit/';
/** The prefix of a local branch's id, before its repo and name. */
export const BRANCH = 'git/branch/';

/** A commit as the store keeps it. */
export interface KeptCommit {
  /** The repo it was read from, `<host>/<path>` in lower case (publishedNamespace). */
  repo: string;
  /** Its tree's SHA-1. */
  tree: string;
  /** When it was read, in RFC 3339. */
  read: string;
  /** The data files the app left out, which didn't fit. */
  skipped: string[];
  /** For a commit the workspace made, the user's change to the library. */
  local?: LocalCommit;
  /** For a repo's commit a bundle's pack gave, whose tree its host hasn't confirmed yet. */
  packed?: true;
}

/** A commit the workspace made on top of another, the user's change to a library. */
export interface LocalCommit extends CommitFields {
  /** The local branch it's on. */
  branch: string;
}

/** A local branch of a repo: the user's commits on top of one of the repo's. */
export interface LocalBranch {
  /** The repo, `<host>/<path>` in lower case. */
  repo: string;
  name: string;
  /** The repo's commit it starts on. */
  base: string;
  /** Its newest commit. */
  head: string;
}

/** The git objects kept in the browser workspace's store, read back by their SHA-1s. */
export class GitStore {
  /** The browser workspace's store, which keeps the objects. */
  readonly store: ObjectStore;
  /** The clock for when a commit is read. */
  readonly now: () => Date;

  constructor(store: ObjectStore, now: () => Date) {
    this.store = store;
    this.now = now;
  }

  /** A commit kept here, or undefined when none is. */
  async commit(sha: string): Promise<KeptCommit | undefined> {
    const object = await this.object(GIT_TYPE, `${COMMIT}${sha}`);
    if (!isObject(object)) {
      return undefined;
    }
    const { repo, tree, read, skipped, local, packed } = object;
    const { parent, branch, message, time } = isObject(local) ? local : {};
    if (typeof repo !== 'string' || typeof tree !== 'string' || typeof read !== 'string' || !Array.isArray(skipped)
      || (local !== undefined && (typeof parent !== 'string' || typeof branch !== 'string' || typeof message !== 'string' || typeof time !== 'string'))) {
      throw new RpcError(Code.DATA_LOSS, `The workspace's commit ${sha} isn't one: it must hold {"repo", "tree", "read", "skipped", "local"?}`);
    }
    return {
      repo, tree, read, skipped: skipped.filter((path): path is string => typeof path === 'string'),
      ...(local !== undefined && { local: { parent: parent as string, branch: branch as string, message: message as string, time: time as string } }),
      ...(packed === true && { packed }),
    };
  }

  /** The local branches, by repo and name. */
  async branches(): Promise<LocalBranch[]> {
    return (await this.store.list(GIT_TYPE, `^${BRANCH}`)).flatMap(({ object }) => {
      const { repo, name, base, head } = isObject(object) ? object : {};
      return typeof repo === 'string' && typeof name === 'string' && typeof base === 'string' && typeof head === 'string' ? [{ repo, name, base, head }] : [];
    }).sort((a, b) => compare(a.repo, b.repo) || compare(a.name, b.name));
  }

  /** A blob's bytes, or undefined when it isn't kept. */
  async blob(sha: string): Promise<Uint8Array | undefined> {
    const object = await this.object(BLOB_TYPE, sha);
    return isObject(object) && typeof object.value === 'string' ? base64Decode(object.value) : undefined;
  }

  /** A tree's entries, or undefined when it isn't kept. */
  async tree(sha: string): Promise<GitTreeEntry[] | undefined> {
    const object = await this.object(GIT_TYPE, `${TREE}${sha}`);
    const entries = isObject(object) ? object.entries : undefined;
    return Array.isArray(entries)
      ? entries.flatMap((entry) => (isObject(entry) && typeof entry.mode === 'string' && typeof entry.name === 'string' && typeof entry.sha === 'string'
        ? [{ mode: entry.mode, name: entry.name, sha: entry.sha }]
        : []))
      : undefined;
  }

  /** An object's fields, or undefined when it isn't kept. */
  async object(type: string, id: string): Promise<JsonObject | undefined> {
    try {
      return (await this.store.get(type, id)).object ?? undefined;
    } catch (err) {
      if (err instanceof RpcError && err.code === Code.NOT_FOUND) {
        return undefined;
      }
      throw err;
    }
  }
}
