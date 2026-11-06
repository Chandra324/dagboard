// The single-user edition's CodeReview methods: what the user reads beside the trust dialog
// before trusting code from outside the workspace, such as a bundle's bricks or a repo's
// files at a commit, or the ones an update changes, and the outside widgets' code. Scan
// gives the static findings without a key or the network (contracts/ai/code-scan.json): the Pyodide
// host's bridge_core.scan writes the Python files', and the monoserver the widgets' scripts' and
// stylesheets'.
// Review asks the AI vendor for its review with the user's own key, once the user agrees to send
// the files' code, the source's description and the static findings: the review_code feature of
// contracts/ai, whose answer is submit_review's arguments. The app's backend-worker calls them,
// Review with the key's metadata (@microquant/contracts/assistant), and the monoserver serves them
// over the postMessage RPC (rpc.ts). Neither trusts or blocks the code: the user decides. They
// have no gateway method and no proto, as Bundles' methods haven't, so their names are in the
// `singleuser.` package.
//
// Both ends are here because backend-worker and the monoserver may share only the contracts.

const SERVICE = 'singleuser.CodeReview';

/** ScanFilesRequest → CodeScan. */
export const SCAN_FILES = `${SERVICE}/Scan`;
/** ReviewFilesRequest → CodeReview, with the key's metadata. */
export const REVIEW_FILES = `${SERVICE}/Review`;

/** code-scan.json's schemaVersion. */
export const CODE_SCAN_VERSION = 1;

/** Whether Scan reads a file as a widget's code rather than Python: a script or a stylesheet, by its extension. */
export const isWidgetCode = (path: string): boolean => /\.(?:m?js|cjs|css)$/i.test(path);

/** The most text Scan takes, in characters, the files' together. */
export const MAX_SCAN_CHARACTERS = 20 * 1024 * 1024;
/**
 * The most text Review sends the vendor, in characters: the files', the description, the
 * findings' messages, and an update's diff and commit messages together, which leaves the model
 * room for the instructions and its answer.
 */
export const MAX_REVIEW_CHARACTERS = 400_000;

/** A file to scan or review: its path, such as `prices/load.py`, and its text. */
export interface ReviewFile {
  path: string;
  text: string;
}

export interface ScanFilesRequest {
  /**
   * Python files, and widgets' scripts and stylesheets, `.js`, `.mjs`, `.cjs` and `.css`, which
   * are scanned as JavaScript and CSS, with different paths.
   */
  files: ReviewFile[];
  /**
   * The top-level modules the Python files may import besides the standard library, the runtime's
   * lock and the files' own: the rest of a source's, when only an update's changed files are given.
   */
  modules?: string[];
}

/** What a finding is about, code-scan.json's rules. */
export type ScanRule = 'network' | 'browser' | 'dynamic-code' | 'system' | 'unlisted-import' | 'unreadable';

/** A static finding, as code-scan.json describes it. */
export interface ScanFinding {
  rule: ScanRule;
  /** The module imported, the function called, or the kind of data, such as base64; null for an unreadable file. */
  name: string | null;
  /** Its line and column, from 1, or null when it's about the whole file. */
  line: number | null;
  column: number | null;
  message: string;
  /** The hosts it contacts, when its URLs are literals. */
  hosts: string[];
}

/** A file's findings, in line order. */
export interface ScannedFile {
  file: string;
  /** The hosts it names, when it has a network finding. */
  hosts: string[];
  findings: ScanFinding[];
}

/** What the static checks found, as code-scan.json has it. Finding nothing doesn't make code safe. */
export interface CodeScan {
  schemaVersion: number;
  /** The files, sorted by path. */
  files: ScannedFile[];
  /** The hosts the files name, sorted. */
  hosts: string[];
}

/** An update's changes, for the review of an update. */
export interface ReviewUpdate {
  /** The diff from the version the user trusted last. */
  diff: string;
  /** The commit messages, oldest first, when the source is a git repo. */
  commits: string[];
}

export interface ReviewFilesRequest {
  /** The source's title and description, as its author wrote them. */
  title: string;
  description: string;
  /** The files, with different paths: an update's changed files, for an update. */
  files: ReviewFile[];
  /** What Scan found in those files. */
  findings: CodeScan;
  /** For an update. */
  update?: ReviewUpdate;
}

/** What the review says of one file. */
export interface ReviewedBrick {
  /** The file's path, as the request gave it. */
  file: string;
  summary: string;
  /** Each host it contacts, and why. */
  hosts: { host: string; why: string }[];
  /** Where it does what its description doesn't say, or doesn't do what it says. */
  mismatches: string[];
}

/** A concern, ranked. */
export interface ReviewConcern {
  severity: 'high' | 'medium' | 'low';
  /** The file it's in, or null when it's about the code as a whole. */
  file: string | null;
  line: number | null;
  concern: string;
}

/**
 * The vendor's review, submit_review's arguments (contracts/ai/operations/submit_review.json), with
 * an entry for each file of the request. It's the vendor's opinion, and it can be wrong.
 */
export interface CodeReview {
  summary: string;
  bricks: ReviewedBrick[];
  /** The most serious first; empty when it found nothing of concern, which doesn't make the code safe. */
  concerns: ReviewConcern[];
  /** For an update with commit messages, whether the changes do what they say; else null. */
  commits: string | null;
}
