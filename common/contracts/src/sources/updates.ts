// Reviewing what a source has now that the app doesn't read yet, file by file, and applying it.

export interface ReviewUpdateRequest {
  namespace: string;
}

/** What a source has now beside what the app reads of it, file by file, for the user to review before the app reads it. */
export interface SourceUpdateReview {
  namespace: string;
  /** The version the app reads, such as a git source's pinned commit. */
  from: string;
  /** Its newest version, such as its ref's newest commit: `from` when it has nothing new. */
  to: string;
  /** A git source's commits from `from` to `to`, oldest first, by their messages. */
  commits: string[];
  /** The files it changed, added or removed that the app reads, in path order. */
  files: SourceFileChange[];
  /** The `data/` files of `to` the app would leave out, since they'd pass what it reads of a source. */
  skipped: string[];
  /**
   * The source's dagboards whose function nodes `to` would put out of sync with their bricks,
   * in id order, by the brick API check (@microquant/model's brick-api). Default: none.
   */
  outOfSync?: OutOfSyncDagboard[];
}

/**
 * A dagboard whose function nodes an update would put out of sync with their bricks: a brick the
 * update removes, or whose inputs or outputs it makes differ from those the nodes have. A brick is
 * checked only where the repo keeps its metadata, in `.dagboard/bricks/`, since the app runs none
 * of the update's code before the user applies it.
 */
export interface OutOfSyncDagboard {
  /** Its id, which is its title. */
  id: string;
  /** Those bricks, by id as the source's dagboards name them, `_private/<module.path>`, in id order. */
  bricks: string[];
}

/** A file an update changes. */
export interface SourceFileChange {
  /** Its path in the repo layout, such as `rates/fx/convert.py` or `dagboards/FX.dgb`. */
  path: string;
  change: 'added' | 'changed' | 'removed';
  /** A text file's unified diff, as git shows it. A data file has none. */
  diff?: string;
  /** A text file's text at `to`, which a scan of its code reads. A data file, and a removed file, have none. */
  text?: string;
  /**
   * Whether the user's saves not pushed yet change it too, as a git source's may: the update keeps
   * the user's version, and `diff` is from it to `to`'s. Default: false.
   */
  kept?: boolean;
}

/** The version a review answered as `to`, which the app reads from then on. */
export interface ApplyUpdateRequest {
  namespace: string;
  version: string;
}
