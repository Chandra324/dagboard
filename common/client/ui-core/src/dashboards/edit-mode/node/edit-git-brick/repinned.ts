import { gitReference } from '@microquant/contracts/sources';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';

/**
 * The function nodes of `nodesById` that use `repo`'s bricks at the commit `from`, each with its
 * brick at the commit `to`, of `toRepo` when it's given, as `[nodeId, functionId]`.
 */
export function repinned(
  nodesById: Readonly<Record<number, NodeType>>,
  repo: string,
  from: string,
  to: string,
  toRepo?: string
): [number, string][] {
  return Object.entries(nodesById).flatMap(([id, node]) => {
    const git =
      node.type === 'function' ? gitReference(node.functionId) : undefined;
    // Both hosts read a repo's path in any case
    return git !== undefined &&
      git.repo.toLowerCase() === repo.toLowerCase() &&
      git.commit === from
      ? [
          [Number(id), `${toRepo ?? git.repo}@${to}/${git.path}`] as [
            number,
            string,
          ],
        ]
      : [];
  });
}
