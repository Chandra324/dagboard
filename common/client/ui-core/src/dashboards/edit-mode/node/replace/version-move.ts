// The moves Replace brick… and the libraries banner start on a git library's nodes, and
// what Other versions says while the library's versions are checked.
import { t } from '@microquant/model/core/i18n/locale';
import type { GitReference, GitVersions } from '@microquant/contracts/sources';
import type { Wiring } from '@microquant/model/dashboards/utils/slot-mapping';

import {
  libraryNodes,
  tagAt,
  versionName,
  type GitVersionOption,
} from './git-versions.ts';
import type { VersionMove } from './GitVersionMove.tsx';

/** The move of `nodeIds`, nodes of `git`'s library, to the version `option`. */
export function versionMove(
  git: GitReference,
  versions: GitVersions,
  option: Pick<GitVersionOption, 'commit' | 'tag'>,
  wiring: Wiring,
  nodeIds: number[],
  trusted = false
): VersionMove {
  return {
    repo: git.repo,
    commit: option.commit,
    ...(option.tag !== undefined && { tag: option.tag }),
    name: option.tag ?? option.commit.slice(0, 7),
    ...(versions.bases?.[git.commit] !== undefined && {
      base: versionName(git.path, versions.bases[git.commit]!, versions),
    }),
    // A node at the user's own change moves only from Replace brick… on it
    nodes: libraryNodes(wiring.nodesById, git.repo)
      .filter(({ nodeId }) => nodeIds.includes(nodeId))
      .map((node) => {
        const tag = tagAt(node.git.path, node.git.commit, versions);
        return { ...node, ...(tag !== undefined && { tag }) };
      }),
    trusted,
  };
}

/** The library's versions as their query has them. */
interface VersionsQuery {
  isLoading: boolean;
  error: Error | null;
  data?: GitVersions;
}

/** What Other versions says while the library's versions are checked, or that they couldn't be. */
export function versionsStatus(
  { isLoading, error, data }: VersionsQuery,
  commit: string
): string[] {
  if (isLoading) return [t("Checking its library's versions…")];
  if (error) {
    return [t("Its library's versions can't be checked now: {error}", { error: error.message })];
  }
  // A commit the user made by editing the brick: another version leaves it out, unmerged
  if (data?.local?.includes(commit)) {
    return [
      data.bases?.[commit] === undefined
        ? t('It runs a change of your own, so it has no other versions here')
        : t('It runs a change of your own, which another version leaves out: its review shows the change, to make again by hand'),
    ];
  }
  return [];
}
