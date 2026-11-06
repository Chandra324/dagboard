import type { Snapshots } from '@microquant/api-core';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';

/**
 * The dagboard's snapshot, the results the page shows while its first compute runs, or
 * null. A read that fails counts as no snapshot. Not under ['dashboard', ...], whose queries a
 * save updates with the saved dagboard.
 */
const dashboardSnapshotQueryOptions = (
  snapshots: Snapshots | undefined,
  org?: string,
  bucket?: string,
  dashboardId?: string
) =>
  queryOptions({
    queryKey: ['dashboard-snapshot', org, bucket, dashboardId],
    queryFn: (): Promise<DagResultsJson | null> =>
      snapshots!
        .get({ org: org!, bucket: bucket!, id: dashboardId! })
        .catch((e: unknown) => {
          console.error('Error reading the dagboard snapshot', e);
          return null;
        }),
    enabled:
      snapshots !== undefined &&
      dashboardId !== NEW_PAGE_ID &&
      !!dashboardId &&
      !!bucket,
  });

/** The dagboard's snapshot, when the backend keeps snapshots: the single-user edition's does. */
export function useDashboardSnapshot(
  org?: string,
  bucket?: string,
  dashboardId?: string
) {
  const { snapshots } = useBackend();
  return useQuery(
    dashboardSnapshotQueryOptions(snapshots, org, bucket, dashboardId)
  );
}
