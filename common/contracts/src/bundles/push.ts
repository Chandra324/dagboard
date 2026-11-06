// The push of the workspace to the repo it's shared in, through the host's API.

import type { HostedRepo } from './hosted-repos.ts';

/**
 * Pushes the workspace to the default branch of `repo`, as one commit with `message`, of
 * the files a repo to share holds (ExportBundleRequest's `share`), through the host's API: on top
 * of the branch's last commit, whose files outside the workspace's layout stay as they are. The
 * push is refused, as RepoPush's `moved`, when the branch moved since this workspace's last push
 * to it, or holds a workspace this one didn't push, unless `onTop`.
 */
export interface PushRepoRequest {
  repo: HostedRepo;
  message: string;
  /** Pushes on top of the branch as it is, replacing its workspace's files with this one's. */
  onTop?: boolean;
}

/**
 * How a push went:
 * - `pushed`: `commit` is on `branch` now, with `changed` files added, changed or deleted;
 * - `unchanged`: the branch's last commit, `commit`, already holds the workspace, so nothing was pushed;
 * - `moved`: nothing was pushed, since the branch, at `head`, moved since `last`, this workspace's
 *   last push to it, with the messages of the `commits` since, oldest first; or, without `last`,
 *   holds a workspace this one didn't push. A push with `onTop` goes on top of it.
 */
export type RepoPush =
  | { kind: 'pushed'; branch: string; commit: string; changed: number }
  | { kind: 'unchanged'; branch: string; commit: string }
  | { kind: 'moved'; branch: string; head: string; last?: string; commits: string[] };
