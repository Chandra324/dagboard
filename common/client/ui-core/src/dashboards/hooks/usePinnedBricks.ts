// The metadata of a dagboard's git bricks pinned to a commit, `<repo>@<commit>/<module.path>`,
// which the function list leaves out, since each commit's bricks are read by id: the
// brick API check reads them, so a pinned brick isn't taken for one that no longer exists.
import { useCallback } from 'react';
import type {
  FunctionInfoJson,
  FunctionMetadataJson,
} from '@microquant/contracts/shared/faasd';
import { gitReference } from '@microquant/contracts/sources';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { functionInfoQueryOptions } from '../../functions/hooks/useFunctionInfo.ts';

/** The pinned git bricks the function nodes of `nodesById` use, by id, sorted. */
export function pinnedBricks(
  nodesById: Readonly<Record<number, NodeType>>
): string[] {
  const ids = new Set<string>();
  Object.values(nodesById).forEach((node) => {
    if (node.type === 'function' && gitReference(node.functionId)) {
      ids.add(node.functionId);
    }
  });
  return [...ids].sort();
}

/**
 * The metadata of `functionIds`, pinned git bricks, by id, once each is read, but those the
 * workspace can't read, or undefined while any is still being read. `functionIds` is memoized.
 */
export default function usePinnedBricks(
  functionIds: string[]
): Record<string, FunctionMetadataJson> | undefined {
  const { functionCatalog } = useBackend();
  const combine = useCallback(
    (results: UseQueryResult<FunctionInfoJson>[]) =>
      results.some(({ isPending }) => isPending)
        ? undefined
        : Object.fromEntries(
            results.flatMap(({ data }, i) =>
              data?.metadata ? [[functionIds[i]!, data.metadata]] : []
            )
          ),
    [functionIds]
  );
  return useQueries({
    queries: functionIds.map((id) => ({
      ...functionInfoQueryOptions(functionCatalog, id),
      retry: false,
    })),
    combine,
  });
}
