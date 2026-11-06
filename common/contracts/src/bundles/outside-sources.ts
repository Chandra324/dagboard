// The sources from outside the user adds: where a bundle came from, reading one, and updating
// dagboards from it.

import type { DriveProvider as CloudDrive } from '../storage.ts';
import type { HostedRepo } from './hosted-repos.ts';

/**
 * Where a bundle from outside came from, as the user added it: a repo on GitHub or GitLab,
 * at `ref`, the branch, tag or commit it follows, the default branch's name when the user gave
 * none, and `commit`, the one read; a folder the user picked, by its name; or a folder in a cloud
 * drive, by the drive's id for it, with its name when read. A `file` is a .zip the user
 * added before dagboards came only from a place with a URI: its records still load, but
 * nothing reads one any more.
 */
export type BundleOrigin =
  | { kind: 'git'; repo: HostedRepo; ref: string; commit: string }
  | { kind: 'folder'; name: string }
  | { kind: 'drive'; drive: CloudDrive; id: string; name: string }
  | { kind: 'file'; name: string };

/** An origin's name, as the app shows it and a dagboard's source names it: a repo's `<host>/<path>`, or a folder's or a file's name. */
export const originName = (origin: BundleOrigin): string => (origin.kind === 'git' ? `${origin.repo.host}/${origin.repo.path}` : origin.name);

/**
 * What a source holds is read up to this many bytes in all: its code and dagboards always, and its
 * `data/` files, in path order, while they fit. A source whose code and dagboards alone pass it is
 * refused.
 */
export const SOURCE_LIMIT_BYTES = 20 * 1024 * 1024;

/** And up to this many files, beyond which a source is refused. */
export const SOURCE_LIMIT_FILES = 2000;

/**
 * A source to read: a repo on GitHub or GitLab at `ref`, a commit, branch or tag, or else
 * its default branch, through the host's REST API, with no proxy; a folder the user
 * picked, as the window's FileSystemDirectoryHandle, which the monoserver reads; or a folder in a
 * cloud drive the user signed in to, by the drive's id for it, which the monoserver reads
 * through the drive's API with the token the window gave it. Never a .zip, whose code can't be
 * traced back to anywhere, nor a file in a drive, for the same reason.
 */
export type SourceRequest =
  /** `since`, the commit the user trusted, for an update: the answer has the commit messages since. */
  | { kind: 'git'; repo: HostedRepo; ref?: string; since?: string }
  | { kind: 'folder'; folder: unknown }
  | { kind: 'drive'; drive: CloudDrive; id: string };

/**
 * A source as read, for its untrusted preview and import: what the app reads of it, in the
 * workspace's repo layout, as a bundle that Preview and Import take. That's `pyproject.toml`,
 * the package's `.py` files, `dagboards/*.dgb` and `*.results.json`, the samples' index,
 * `dagboards/index.json`, `.dagboard/lock.json` and `.dagboard/bricks/`, and `data/` while it fits
 * in SOURCE_LIMIT_BYTES; nothing else, such as the settings or the sources of its publisher's own
 * workspace.
 */
export interface SourceRead {
  origin: BundleOrigin;
  bundle: Uint8Array;
  /** The `data/` files left out, by path, since they'd pass the limit. */
  skipped: string[];
  /**
   * For a git source read `since` a commit, the messages of the commits since, oldest first, as
   * the host lists them. Empty when the host no longer has that commit.
   */
  commits?: string[];
}

/**
 * An update of dagboards from a source the user added: their source read again, which
 * the update compares, file by file, with what the source had when the user trusted it and what
 * the workspace has now. A file only the source changed takes its change. One the user changed
 * too keeps the user's version, a conflict, and so does a dagboard the source no longer has.
 */
export interface UpdateSourceRequest {
  /** The dagboards, all from that source, by id. */
  dagboards: string[];
  /** The source as read now (SourceRead). */
  origin: BundleOrigin;
  bundle: Uint8Array;
  /**
   * Reads the update for the user's review: nothing is written and none of its code runs.
   * Default: false, the update writes, and the dagboards' sources record the new origin.
   */
  untrusted?: boolean;
}

/** What an update takes, or would, file by file. */
export interface SourceUpdate {
  origin: BundleOrigin;
  /**
   * The files whose source's version isn't the workspace's: the bricks, then the dagboards, then
   * the data files, then the widgets' files, each in path order.
   */
  files: UpdatedFile[];
  /** The top-level Python modules of the source's bricks, which the changed bricks may import. */
  modules: string[];
}

/** A file an update changes, or would but keeps (SourceUpdate). */
export interface UpdatedFile {
  /** Its path in the repo layout. */
  path: string;
  kind: 'brick' | 'dagboard' | 'data' | 'widget';
  /**
   * A brick's id, `_private/<name>`, a dagboard's, a data file's path in `data/`, or a widget
   * package's name, which each of the widget's files the update changes has.
   */
  id: string;
  /**
   * `added` when the workspace doesn't have it, and `removed` for a dagboard the source no longer
   * has, or a widget's file its new version no longer has.
   */
  change: 'added' | 'changed' | 'removed';
  /** Whether the workspace keeps its own version: one the user changed since trusting the source too, or a dagboard the source no longer has. */
  kept: boolean;
  /** A brick's, a dagboard's or a widget's file's text in the source now. */
  text?: string;
  /** For a brick, a dagboard or a widget's file, a unified diff from the workspace's version to the source's, with 3 lines of context. */
  diff?: string;
  /** For a widget package the update takes, why it won't be installed, when it can't be: a built-in widget or another package has its widget's type. */
  refused?: string;
}
