// The git hosts the workspace may be kept in or pushed to, and the user's tokens for them.

import type { HostedRepo } from '@microquant/contracts/bundles';
import type { GitServer } from '@microquant/contracts/storage';

/** A git host the workspace may be pushed to. */
export type GitHost = HostedRepo['host'];

/**
 * A git host the user keeps a token for: GitHub or GitLab, or a git server the user names by its
 * URL, by its origin, as @microquant/contracts/storage's GitServer.
 */
export type RepoHost = GitHost | GitServer;

/** What a host's one-click sign-in lets the app do: read a source, or write too, for a sync or a push. */
export type GitAccess = 'read' | 'write';

/** A host's token settings, without the token. */
export interface HostTokenStatus {
  /** Whether a token is set. */
  set: boolean;
  /** Whether "Remember on this device" is on, so the token outlasts the browser session. */
  remember: boolean;
  /**
   * What the token may do, where it came from a one-click sign-in to the host rather than
   * pasted: write, or only read, as GitLab's for a private source.
   */
  connected?: GitAccess;
}

/** A host the user may connect with one click, rather than paste a token for. */
export interface HostSignIn {
  host: GitHost;
  /** The host's page where the user chooses the repos the app reaches, as a GitHub App's installation, where it has one. */
  install?: string;
}

/** What `HostTokens.set` changes. A field left out keeps its value. */
export interface HostTokenUpdate {
  token?: string;
  remember?: boolean;
}

/**
 * The user's own tokens for the git hosts the workspace is pushed to, one per host, kept
 * as the AI key is: in the window, and travelling to the backend only with `Bundles.pushRepo`.
 * A git server the user names by its URL has a token of its own, by its origin, for the
 * syncs of a repo there. Only the single-user edition has them. Nothing here gives a token back.
 */
export interface HostTokens {
  status(host: RepoHost): Promise<HostTokenStatus>;
  /**
   * Sets the host's token or its "Remember on this device", and resolves with the new status.
   * Turning "Remember" off forgets the token on this device once the session ends. An empty token
   * rejects with INVALID_ARGUMENT.
   */
  set(host: RepoHost, update: HostTokenUpdate): Promise<HostTokenStatus>;
  /** Removes the host's token, pasted or from a sign-in, from every tab of the app, and keeps its "Remember". */
  clear(host: RepoHost): Promise<void>;
  /** The hosts the user may connect with one click, where the app offers any. */
  signIns?: readonly HostSignIn[];
  /**
   * Opens the host's sign-in in a window of its own, which only a click may do, asking for what
   * `access` needs, and resolves with the new status once the window keeps the token, which
   * replaces one pasted, or undefined when the user refused or closed the window. Rejects with
   * FAILED_PRECONDITION where the browser blocked the window, and with the host's refusal.
   */
  signIn?(host: GitHost, access: GitAccess): Promise<HostTokenStatus | undefined>;
  /**
   * Keeps `token` for the reads of one private repo added as a source, apart from the
   * host's token, which the workspace's syncs and pushes send and which this leaves as it is, or
   * forgets the repo's own with undefined. It follows the host's "Remember on this device". An
   * empty token rejects with INVALID_ARGUMENT.
   */
  setSource?(repo: HostedRepo, token: string | undefined): Promise<void>;
}
