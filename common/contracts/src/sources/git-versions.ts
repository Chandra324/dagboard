// A git library's versions, the review of moving a dagboard's bricks to another of its commits,
// and trusting that commit.

import type { FunctionMetadataJson } from '../../shared/ts/faasd_pb.ts';
import type { SourceFileChange } from './updates.ts';

/** A git library, by its repo, `<host>/<owner>/<repo>`, such as `github.com/acme/rates`. */
export interface GitVersionsRequest {
  repo: string;
}

/** A git library's versions, as its host has them now. */
export interface GitVersions {
  repo: string;
  /** Its version tags (parseVersionTag), each with its commit, as the host lists them: the newest 100 at most. */
  tags: GitTag[];
  /** Its default branch, and the commit at its head. */
  head: { branch: string; commit: string };
  /**
   * The commits of its that only the workspace has, which the user made by editing a brick.
   * Replace brick… offers a brick pinned to one the versions of its base, which leave its changes out.
   */
  local?: string[];
  /**
   * The base of each of `local`'s commits the workspace knows it of: the repo's commit the user's
   * changes start on. Without one, a brick pinned to the commit has no other versions here.
   */
  bases?: Record<string, string>;
}

/** A version tag, `vX.Y.Z`, or `<library>/vX.Y.Z` in a repo of several libraries, and its commit. */
export interface GitTag {
  name: string;
  commit: string;
}

/** A version tag's library, in a repo of several, and its three numbers. */
export interface VersionTag {
  library?: string;
  numbers: [number, number, number];
}

const VERSION_TAG = /^(?:([A-Za-z_][A-Za-z0-9_]*)\/)?v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;

/**
 * A version tag of a git library: `vX.Y.Z`, or `<library>/vX.Y.Z` in a repo of several
 * libraries. Undefined for any other tag. A minor or patch tag may not change a released brick's API.
 */
export function parseVersionTag(name: string): VersionTag | undefined {
  const match = VERSION_TAG.exec(name);
  return match === null
    ? undefined
    : { ...(match[1] !== undefined && { library: match[1] }), numbers: [Number(match[2]), Number(match[3]), Number(match[4])] };
}

/** Moving a dagboard's bricks of a git library from one of its commits to another. */
export interface ReviewGitVersionRequest {
  /** The repo, `<host>/<owner>/<repo>`. */
  repo: string;
  /** The commit the bricks are pinned to now, which the workspace keeps. */
  from: string;
  /** The commit they'd move to: its full sha, which GitVersions answered. */
  to: string;
  /** The bricks' module paths, as their references name them, whose metadata the review answers. */
  bricks: string[];
}

/** What another commit of a git library changes, file by file, for the user to review before a dagboard moves to it. */
export interface GitVersionReview {
  repo: string;
  from: string;
  to: string;
  /**
   * Its commits from `from` to `to`, oldest first, by their messages, or from `local`'s base, for a
   * `from` of the user's: none when the host can't compare them.
   */
  commits: string[];
  /** The files `to` changed, added or removed that the app reads, in path order, from `from`, or from `local`'s base. */
  files: SourceFileChange[];
  /** The `data/` files of `to` the app leaves out. */
  skipped: string[];
  /** The bricks the request named, in its order. */
  bricks: GitBrickVersion[];
  /**
   * For a `from` only the workspace has: the repo's commit the user's changes start on, and
   * the files they change from it, which `to` leaves out. The app merges none of them.
   */
  local?: { base: string; files: SourceFileChange[] };
}

/**
 * A brick at both commits, with its metadata where the repo keeps it, in `.dagboard/bricks/`, for
 * its code there: the app runs none of `to`'s code before the user trusts it, so a brick
 * whose metadata `to` doesn't keep is checked once it's trusted.
 */
export interface GitBrickVersion {
  /** Its module path. */
  path: string;
  /** Whether `to` has it. */
  present: boolean;
  before?: FunctionMetadataJson;
  after?: FunctionMetadataJson;
}

/** A git library's commit the user trusts, with its version tag, if the user chose it by one. */
export interface TrustGitVersionRequest {
  repo: string;
  commit: string;
  tag?: string;
}
