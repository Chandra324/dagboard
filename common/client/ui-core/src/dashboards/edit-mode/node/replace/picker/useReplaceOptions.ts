import { useMemo } from 'react';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../../../../core/backend/BackendProvider.tsx';
import { useScope } from '../../../../../core/tenant/TenantProvider.tsx';
import useAllFunctions from '../../../../hooks/useAllFunctions.ts';
import { bricksFor } from '../../function/Selection.tsx';
import { replaceOptions, type ReplaceOptions } from '../replace-options.ts';

/**
 * The bricks the picker offers in `node`'s place, from the dagboard's bucket `bucket`: undefined
 * until the bricks are read, and the bricks other orgs share, where the backend has them.
 */
export function useReplaceOptions(
  node: FunctionNode,
  bucket: string | undefined
): {
  options: ReplaceOptions | undefined;
  isLoading: boolean;
  /** Whether the backend has sources side by side. */
  sideBySide: boolean;
} {
  const scope = useScope();
  const { workspaceSources, sharedBricks } = useBackend();
  const { data: everyFunction, isLoading } = useAllFunctions();
  // The bricks other orgs share with the user, where the backend has them: none if they can't be read
  const shared = useQuery({
    queryKey: ['shared-bricks'],
    queryFn: () => sharedBricks!.list(),
    enabled: sharedBricks !== undefined,
  });
  const options = useMemo(
    () =>
      everyFunction &&
      (sharedBricks === undefined || !shared.isPending) &&
      replaceOptions(
        node,
        bricksFor(
          everyFunction.items,
          scope,
          workspaceSources === undefined ? undefined : bucket
        ),
        scope,
        sharedBricks === undefined ? undefined : (shared.data?.items ?? {})
      ),
    [
      everyFunction,
      sharedBricks,
      shared.isPending,
      shared.data,
      node,
      scope,
      workspaceSources,
      bucket,
    ]
  );
  return {
    options: options || undefined,
    isLoading,
    sideBySide: workspaceSources !== undefined,
  };
}
