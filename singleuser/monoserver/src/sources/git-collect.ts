// What the workspace's store stops keeping of its git objects (git-store.ts): the commits nothing
// needs any more, once they've been kept for an hour, and the trees and blobs that only they reach.

import { isObject } from '../json.ts';
import type { ObjectKey } from '../store/object-store.ts';
import { SUBMODULE_MODE, TREE_MODE } from './git-format.ts';
import { BLOB_TYPE, COMMIT, GIT_TYPE, TREE, type GitStore } from './git-store.ts';

/** How long a commit read is kept whether or not something needs it. */
const KEEP_NEW = 60 * 60 * 1000;

/**
 * Drops the commits that aren't in `keep` and were read over an hour ago, and the trees and
 * blobs that no other commit reaches (GitObjects.collect).
 */
export async function collect(workspace: GitStore, keep: Iterable<string>): Promise<void> {
  const roots = new Set(keep);
  for (const { base, head } of await workspace.branches()) {
    roots.add(base).add(head);
  }
  // A local commit keeps the user's commits it follows, back to the repo's, which publishing it
  // pushes and a pack carries
  for (const root of [...roots]) {
    for (let at = (await workspace.commit(root))?.local?.parent; at !== undefined && !roots.has(at); at = (await workspace.commit(at))?.local?.parent) {
      roots.add(at);
    }
  }
  const now = workspace.now().getTime();
  const live: string[] = [];
  const dead: ObjectKey[] = [];
  for (const { id, object } of await workspace.store.list(GIT_TYPE, `^${COMMIT}`)) {
    const sha = id.slice(COMMIT.length);
    const { tree, read } = isObject(object) ? object : {};
    if (roots.has(sha) || (typeof read === 'string' && now - Date.parse(read) < KEEP_NEW)) {
      if (typeof tree === 'string') {
        live.push(tree);
      }
    } else {
      dead.push({ type: GIT_TYPE, id });
    }
  }
  if (dead.length === 0) {
    return;
  }
  const trees = new Set<string>();
  const blobs = new Set<string>();
  const walk = async (sha: string): Promise<void> => {
    if (trees.has(sha)) {
      return;
    }
    trees.add(sha);
    for (const { mode, sha: entry } of (await workspace.tree(sha)) ?? []) {
      if (mode === TREE_MODE) {
        await walk(entry);
      } else if (mode !== SUBMODULE_MODE) {
        blobs.add(entry);
      }
    }
  };
  for (const tree of live) {
    await walk(tree);
  }
  const unreached = [
    ...(await workspace.store.list(GIT_TYPE, `^${TREE}`)).filter(({ id }) => !trees.has(id.slice(TREE.length))),
    ...(await workspace.store.list(BLOB_TYPE)).filter(({ id }) => !blobs.has(id)),
  ];
  await workspace.store.write({ delete: [...dead, ...unreached.map(({ type, id }) => ({ type, id }))] });
}
