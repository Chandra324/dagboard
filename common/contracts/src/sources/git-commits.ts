// A git library's commits the workspace keeps: the user's own, made by editing a brick and
// published to a repo of theirs, those a dagboard pins, and those it needs trusted.

import type { HostedRepo } from '../bundles.ts';

/** A git library's brick's new code, which the workspace commits on top of the commit it's pinned to. */
export interface CommitGitBrickRequest {
  /** The brick, pinned to a commit the workspace keeps and the user trusts: `<repo>@<commit>/<module.path>`. */
  brick: string;
  code: string;
  /** The title of the dagboard it's edited in, which names the local branch a change to the repo's upstream commit starts. */
  dagboard: string;
  /** Default: `Change <module.path>`. */
  message?: string;
}

/**
 * The local commit: the library's whole tree, with the brick changed. A dagboard pins it as it pins
 * the repo's, so its other bricks of that library move to it too.
 */
export interface CommitGitBrickResponse {
  /** The brick at the new commit, `<repo>@<commit>/<module.path>`. */
  brick: string;
  commit: string;
  /** The local branch it's on, `<library>-<dagboard>`, whose first commit is on the repo's commit. */
  branch: string;
}

/**
 * Pushes the local branch a brick's commit is on, from the repo's commit it starts on to that
 * commit, to a branch of the same name in `to`, typically the user's fork of the repo. Each
 * commit keeps its message and time. GitHub only, for now.
 */
export interface PublishGitBranchRequest {
  /** The brick, pinned to one of the user's own commits: `<repo>@<commit>/<module.path>`. */
  brick: string;
  /** The repo to push to, which must have the commit the branch starts on, as a fork has until it's synced past it. */
  to: HostedRepo;
  /** Answers what the push would send, and pushes nothing, so it needs no token. */
  dryRun?: boolean;
}

/**
 * What a push sends, and, once pushed, the brick in `to` at the commit pushed, which a dagboard
 * pins in place of the local one. A brick at the repo's own commit has no commits to send.
 */
export interface PublishGitBranchResponse {
  /** The branch, the local one's name, empty for a brick at the repo's own commit. */
  branch: string;
  /** The repo's commit the branch starts on. */
  base: string;
  /** The messages of the user's commits that the push sends, oldest first. */
  commits: string[];
  /** Once pushed: the brick at the commit pushed, `<to's host>/<to's path>@<commit>/<module.path>`. */
  brick?: string;
  /** Once pushed: the commit, which is the local one's sha when the host builds it as the app does. */
  commit?: string;
}

/** A git library's commit, as a pinned brick names it: `<repo>@<commit>/<module.path>`. */
export interface PinnedCommitRequest {
  /** The repo, `<host>/<owner>/<repo>`, in any case. */
  repo: string;
  commit: string;
}

/** A git library's commit the workspace keeps, which a dagboard pins its bricks to. */
export interface PinnedCommit {
  /** The repo, in lower case. */
  repo: string;
  commit: string;
  /** The version tag the commit was pinned at, when it was. */
  tag?: string;
  /** Whether it's a commit of the user's own, on a local branch. */
  local?: boolean;
}

/**
 * The git libraries' commits a dagboard pins whose code the user hasn't trusted, as a
 * dagboard brought in from a source lists those its source's lock names. Nothing is trusted or
 * added for the user: each is vetted on its own, and trusted with TrustGitVersion, and until then
 * its bricks don't run, so the dagboard opens read-only.
 */
export interface NeededLibraries {
  /** In repo, then commit, order. */
  libraries: NeededLibrary[];
}

/** A git library's commit a dagboard pins, with the bricks of it its nodes use. */
export interface NeededLibrary {
  /** The repo, `<host>/<owner>/<repo>`, in lower case. */
  repo: string;
  commit: string;
  /** Its bricks the dagboard uses, by module path, in path order. */
  bricks: string[];
  /** Whether the workspace keeps its files already, as from a bundle the user imported, which it then runs offline once trusted. */
  kept: boolean;
}
