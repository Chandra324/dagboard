// Where a dagboard of the workspace came from, when it came from outside the app, as the
// backend's bundles keep it: it opens locked while another import has changed a brick it uses.
import type { Bundles, DagboardSource } from '@microquant/api-core';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';
import { useScope } from '../../tenant/TenantProvider.tsx';

/**
 * The dagboard's source, or null. A read that fails counts as none, as a snapshot's does. Only the
 * workspace's own dagboards, in the root org's private bucket, have one.
 */
const dagboardSourceQueryOptions = (
  bundles: Bundles | undefined,
  dashboardId: string,
  enabled: boolean
) =>
  queryOptions({
    queryKey: ['dagboard-source', dashboardId],
    queryFn: (): Promise<DagboardSource | null> =>
      bundles!.source(dashboardId).catch((e: unknown) => {
        console.error('Error reading where the dagboard came from', e);
        return null;
      }),
    enabled:
      bundles !== undefined &&
      enabled &&
      dashboardId !== NEW_PAGE_ID &&
      dashboardId !== '',
  });

export function useDagboardSource(
  org: string,
  bucket: string,
  dashboardId: string
) {
  const { bundles } = useBackend();
  const scope = useScope();
  return useQuery(
    dagboardSourceQueryOptions(
      bundles,
      dashboardId,
      org === scope.rootOrg && bucket === scope.privateBucket
    )
  );
}
