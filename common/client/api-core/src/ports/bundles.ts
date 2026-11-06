// Bundles: the workspace, or some of its dagboards, as one file, and the sandbox a bundle from
// outside opens in.

import type {
  BundleConflicts, BundleImport, BundleOrigin, BundlePreview, DagboardSource, PushRepoRequest, RepoPush, SourceUpdate, UpdateSourceRequest,
} from '@microquant/contracts/bundles';
import type { DagCompute } from './compute.ts';
import type { DagboardRepository } from './dagboards.ts';
import type { FunctionCatalog } from './functions.ts';
import type { Snapshots } from './snapshots.ts';
import type { Widgets } from './widgets.ts';

/**
 * Bundles: the workspace, or some of its dagboards, as one file, a zip of bundle format
 * v1, and back. Only the single-user edition has them: backend-http has no Bundles. A bundle from
 * outside the app opens untrusted until the user trusts it, and the workspace keeps where the
 * dagboards it brought came from. Until then, it opens in a sandbox, where its dagboards
 * compute apart from the workspace.
 */
export interface Bundles {
  /** The whole workspace as a bundle, or the chosen dagboards with the temporary bricks and snapshots they use. */
  export(dagboards?: string[]): Promise<Uint8Array>;
  /**
   * The whole workspace as a repo to share: a zip of the files git commits, so without the
   * results of the dagboards that don't keep theirs, under one folder named after the workspace's
   * library, which unzips into a working tree.
   */
  exportRepo(): Promise<Uint8Array>;
  /** What importing the bundle would do, without writing anything. */
  preview(bundle: Uint8Array): Promise<BundlePreview>;
  /**
   * Imports the bundle, replacing or skipping the ids that already exist. A bundle of a newer
   * format version rejects with FAILED_PRECONDITION, and a malformed one with INVALID_ARGUMENT,
   * and neither writes anything. `untrusted` writes nothing, runs none of the bundle's code, and
   * resolves with what its preview shows; `source`, the name of the file a bundle from outside
   * came from, or the origin of a source the user added (Sources), records it as the source of
   * each dagboard written.
   */
  import(bundle: Uint8Array, conflicts: BundleConflicts, options?: BundleImportOptions): Promise<BundleImport>;
  /** Where the dagboard came from, as the user trusted it, or null for one that didn't come from outside. */
  source(dagboard: string): Promise<DagboardSource | null>;
  /** Trusts the dagboard again, as it is now. Rejects with NOT_FOUND for one that didn't come from outside. */
  trust(dagboard: string): Promise<DagboardSource>;
  /** Where each dagboard that came from outside came from, in id order. */
  listSources(): Promise<DagboardSource[]>;
  /**
   * Updates dagboards from a source the user added to the source as read again: see
   * UpdateSourceRequest. `untrusted` writes nothing, for the user's review of what it takes.
   * Rejects with NOT_FOUND for a dagboard that didn't come from outside.
   */
  update(request: UpdateSourceRequest): Promise<SourceUpdate>;
  /**
   * Opens the bundle in a sandbox of its own, and resolves with the sandbox's ports. A
   * bundle the import refuses rejects as the import does, and opens none.
   */
  openSandbox(bundle: Uint8Array): Promise<Sandbox>;
  /**
   * Pushes the workspace to the default branch of the repo it's shared in, through the
   * host's API, with the user's token for that host (HostTokens), and resolves with how it went:
   * see PushRepoRequest and RepoPush. Rejects with UNAUTHENTICATED without a token, or for one the
   * host refuses, PERMISSION_DENIED for one that can't write the repo, NOT_FOUND for a repo the
   * token can't see, ABORTED when the branch moved while pushing, RESOURCE_EXHAUSTED once the
   * host's limit of requests is used up, and UNAVAILABLE when the host can't be reached or fails.
   */
  pushRepo(request: PushRepoRequest): Promise<RepoPush>;
}

/**
 * A bundle from outside, open in a sandbox: a workspace of its own, in memory, that holds
 * the bundle alone, so its dagboards compute as they open, without the user trusting it. Its
 * bricks run in runtime hosts of their own, where they reach neither the user's workspace nor the
 * user's own bricks. Its ports read and write the sandbox's workspace, and nothing of it is kept.
 */
export interface Sandbox {
  dagCompute: DagCompute;
  functionCatalog: FunctionCatalog;
  dagboardRepository: DagboardRepository;
  snapshots: Snapshots;
  /**
   * The outside widget packages the bundle carries, installed in the sandbox's
   * workspace alone, for a backend that installs them.
   */
  widgets?: Widgets;
  /** Drops the sandbox. Its ports' calls then reject with NOT_FOUND. */
  close(): Promise<void>;
}

/** How Bundles.import goes: see ImportBundleRequest. */
export interface BundleImportOptions {
  untrusted?: boolean;
  source?: string | BundleOrigin;
}
