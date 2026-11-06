// The checks of code from outside the workspace before the user trusts it.
//
// The review's shapes are @microquant/contracts/code-review's, written out, since studio, which
// loads api-core, doesn't load that entry. CODE_REVIEW_LIMITS (../code-review.ts) gives its limits.

/** A Python file to scan or review: its path, such as `prices/load.py`, and its text. */
export interface CodeReviewFile {
  path: string;
  text: string;
}

/** What a static finding is about: code-scan.json's rules. */
export type CodeScanRule = 'network' | 'browser' | 'dynamic-code' | 'system' | 'unlisted-import' | 'unreadable';

/** A static finding. */
export interface CodeScanFinding {
  rule: CodeScanRule;
  /** The module imported, the function called, or the kind of data, such as base64; null for an unreadable file. */
  name: string | null;
  /** Its line and column, from 1, or null when it's about the whole file. */
  line: number | null;
  column: number | null;
  message: string;
  /** The hosts it contacts, when its URLs are literals. */
  hosts: string[];
}

/** A file's static findings, in line order. */
export interface CodeScanFile {
  file: string;
  /** The hosts it names, when it has a network finding. */
  hosts: string[];
  findings: CodeScanFinding[];
}

/** What the static checks found, as `common/contracts/ai/code-scan.json` has it. Finding nothing doesn't make code safe. */
export interface CodeScan {
  schemaVersion: number;
  /** The files, sorted by path. */
  files: CodeScanFile[];
  /** The hosts the files name, sorted. */
  hosts: string[];
}

/** An update's changes, for the review of an update. */
export interface CodeReviewUpdate {
  /** The diff from the version the user trusted last. */
  diff: string;
  /** The commit messages, oldest first, when the source is a git repo. */
  commits: string[];
}

/** What the AI reviews. */
export interface CodeReviewRequest {
  /** The source's title and description, as its author wrote them. */
  title: string;
  description: string;
  /** The files, with different paths: an update's changed files, for an update. */
  files: CodeReviewFile[];
  /** What `scan` found in those files. */
  findings: CodeScan;
  update?: CodeReviewUpdate;
}

/** What the review says of one file. */
export interface CodeReviewBrick {
  file: string;
  summary: string;
  /** Each host it contacts, and why. */
  hosts: { host: string; why: string }[];
  /** Where it does what its description doesn't say, or doesn't do what it says. */
  mismatches: string[];
}

/** A concern of the review, ranked. */
export interface CodeReviewConcern {
  severity: 'high' | 'medium' | 'low';
  /** The file it's in, or null when it's about the code as a whole. */
  file: string | null;
  line: number | null;
  concern: string;
}

/** The AI vendor's review, with an entry for each file, in the request's order. It's the vendor's opinion, and it can be wrong. */
export interface CodeReviewResult {
  summary: string;
  bricks: CodeReviewBrick[];
  /** The most serious first; empty when it found nothing of concern, which doesn't make the code safe. */
  concerns: CodeReviewConcern[];
  /** For an update with commit messages, whether the changes do what they say; else null. */
  commits: string | null;
}

/**
 * The checks of code from outside the workspace before the user trusts it: the static
 * findings, and the AI vendor's review with the user's own key. Neither trusts or blocks the code:
 * the user decides. Only the single-user edition has it: backend-http has none.
 */
export interface CodeReview {
  /**
   * The static findings in Python files, and in widgets' scripts and stylesheets (`.js`, `.mjs`,
   * `.cjs` and `.css`), read without running them, with no key and no network. `modules`
   * are the top-level modules the Python files may import besides the runtime's and their own:
   * the rest of a source's, when only an update's changed files are given. A request outside the
   * limits rejects with INVALID_ARGUMENT.
   */
  scan(files: CodeReviewFile[], modules?: string[], signal?: AbortSignal): Promise<CodeScan>;
  /**
   * The AI vendor's review of the files, with their findings, the source's description and an
   * update's changes, which go to the vendor with the user's key: call it only once the user has
   * agreed to that. It rejects with FAILED_PRECONDITION and `AI_KEY_MISSING` without a key, and
   * INVALID_ARGUMENT for a request outside the limits. Aborting the signal cancels the review, and
   * it rejects with the signal's reason.
   */
  review(request: CodeReviewRequest, signal?: AbortSignal): Promise<CodeReviewResult>;
}
