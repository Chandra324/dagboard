// The dagboards' files: each dagboard's `.dgb`, in @microquant/contracts/dgb's format, with the
// brick ids its files name bricks by, and its last results, kept with it in `dagboards/` or as a
// snapshot git ignores.

import { toJson, type JsonValue } from '@bufbuild/protobuf';
import type { BundleSearchMetadata } from '@microquant/contracts/bundles';
import { DgbError, lockedBrickIds, readDgb, singleUserBrickIds, writeDgb, type BrickIds } from '@microquant/contracts/dgb';
import type { PinnedCommit } from '@microquant/contracts/repo-layout';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { DagResultsSchema, type DagResults } from '@microquant/contracts/shared/dag';
import { DagboardSchema, type DagboardJson } from '@microquant/contracts/shared/dagboard';
import { messageOf } from '../../errors.ts';
import { isObject } from '../../json.ts';
import { canonicalJson, invalid, parseJson } from '../files.ts';
import type { BundleDagboard } from '../format.ts';
import { checkId, readMessage } from './encoding.ts';
import { DAGBOARDS, dgbPath, repoSnapshotPath, RESULTS, resultsPath, SNAPSHOTS, titleOfPath } from './paths.ts';

/**
 * How the files name bricks: the edition's ids for the app's libraries and the workspace's, and with
 * the lock's commits, a git library's at its one commit in the lock by the library.
 */
export const repoBrickIds = (library: string, appLibraries: Iterable<string>, commits: readonly PinnedCommit[] = []): BrickIds =>
  lockedBrickIds(singleUserBrickIds(appLibraries, library), commits);

/** A dagboard's `.dgb` file. Throws INVALID_ARGUMENT for a dagboard that format dgb/1 can't hold. */
export function dgbFile({ id, dagboard, searchMetadata }: BundleDagboard, ids: BrickIds): Uint8Array {
  checkId(id, 'the repo');
  const single = searchMetadata?.singleValue ?? {};
  const tags = searchMetadata?.multiValue?.tags?.items;
  try {
    return new TextEncoder().encode(writeDgb({
      title: id,
      ...(single.description && { description: single.description }),
      ...(single.icon && { icon: single.icon }),
      ...(tags?.length && { tags }),
      dagboard: toJson(DagboardSchema, dagboard) as DagboardJson,
    }, ids));
  } catch (err) {
    throw invalid(`${dgbPath(id)}: ${messageOf(err)}`);
  }
}

/**
 * The dagboard in a `.dgb` file at `path`, with the references it names that resolve to nothing.
 * Throws INVALID_ARGUMENT for a file that isn't one, or isn't at its title's file name, and
 * FAILED_PRECONDITION for a newer format than dgb/1.
 */
export function readDgbFile(path: string, bytes: Uint8Array, ids: BrickIds, now?: Date): BundleDagboard & { unresolved: string[] } {
  let read;
  try {
    read = readDgb(bytes, ids, { now });
  } catch (err) {
    if (err instanceof DgbError && err.reason === 'newer') {
      throw new RpcError(Code.FAILED_PRECONDITION, `${path}: ${err.message}`);
    }
    throw invalid(`${path}: ${messageOf(err)}`);
  }
  checkId(read.title, path);
  if (dgbPath(read.title) !== path) {
    throw invalid(`${path} holds the dagboard ${JSON.stringify(read.title)}, whose file is ${dgbPath(read.title)}`);
  }
  const { title, description, icon, tags } = read;
  const searchMetadata: BundleSearchMetadata | null = description === undefined && icon === undefined && tags === undefined ? null : {
    singleValue: { ...(description !== undefined && { description }), ...(icon !== undefined && { icon }) },
    multiValue: tags === undefined ? {} : { tags: { items: tags } },
  };
  return { id: title, dagboard: readMessage(DagboardSchema, read.dagboard as JsonValue, `${path}: dagboard`), searchMetadata, unresolved: read.unresolved };
}

/** A dagboard's last results, in `dagboards/<title>.results.json` when they're kept with it, or else `.dagboard/snapshots/`. */
export function snapshotFile(title: string, snapshot: DagResults, results: boolean): { path: string; bytes: Uint8Array } {
  checkId(title, 'the repo');
  return { path: results ? resultsPath(title) : repoSnapshotPath(title), bytes: canonicalJson({ title, dagResults: toJson(DagResultsSchema, snapshot) }) };
}

/** The results in a snapshot's file. Throws INVALID_ARGUMENT for one that isn't, or whose name isn't its title's. */
export function readSnapshotFile(path: string, bytes: Uint8Array): { title: string; snapshot: DagResults; results: boolean } {
  const results = path.startsWith(DAGBOARDS);
  const named = results ? titleOfPath(path, DAGBOARDS, RESULTS) : titleOfPath(path, SNAPSHOTS, '.json');
  const json = parseJson(path, bytes);
  if (!isObject(json) || typeof json.title !== 'string' || named !== json.title) {
    throw invalid(`${path} must hold {"title", "dagResults"}, with the title its name gives`);
  }
  return { title: json.title, snapshot: readMessage(DagResultsSchema, json.dagResults, `${path}: dagResults`), results };
}
