import type { SearchMetadataJson } from '@microquant/api-core';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import {
  notifyManager,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { usePersistenceRequest } from '../../core/workspace-storage/workspace-storage.ts';
import type { LoadedDagboard } from './useDashboard.ts';

/** The saves' key, which the bundles' overlays hear of to warn on the first. */
export const DAGBOARD_SAVE_KEY = ['dashboard-save'];

/**
 * A save refused because the stored dagboard changed since the version the page's edits are
 * based on, as the assistant, a sync or another tab saves it. The dagboard's query has
 * the stored one then, so the page says so, and the user loads it or keeps their edits.
 */
export class DagboardChangedElsewhere extends Error {
  name = 'DagboardChangedElsewhere';

  constructor() {
    super('The dagboard changed elsewhere since it was read');
  }
}

export interface DagboardSave {
  org: string;
  bucket: string;
  dashboardId: string;
  dashboard: DagboardJson;
  searchMetadata: SearchMetadataJson;
  /**
   * The stored version the page's edits are based on. The save first reads the stored
   * dagboard's, and refuses with DagboardChangedElsewhere when they differ. Without it, as for a
   * new dagboard or a copy, or a backend that tells no versions, the save writes at once.
   */
  parentVersion?: string;
  /** Refuses with ALREADY_EXISTS where the place has a dagboard with the id. */
  disallowOverwrite?: boolean;
}

export default function useDashboardSaver() {
  const { dagboardRepository } = useBackend();
  const requestPersistence = usePersistenceRequest();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: DAGBOARD_SAVE_KEY,
    mutationFn: async ({
      org,
      bucket,
      dashboardId,
      dashboard,
      searchMetadata,
      parentVersion,
      disallowOverwrite,
    }: DagboardSave) => {
      const ref = { org, bucket, id: dashboardId };
      if (parentVersion !== undefined) {
        // A read that fails, as for a dagboard deleted elsewhere, leaves the save to the backend
        const stored = await dagboardRepository
          .get(ref)
          .catch(() => undefined);
        if (
          stored?.dagboard != null &&
          stored.version !== undefined &&
          stored.version !== parentVersion
        ) {
          queryClient.setQueryData<LoadedDagboard>(
            ['dashboard', org, bucket, dashboardId],
            {
              dashboard: stored.dagboard,
              searchMetadata: stored.searchMetadata,
              version: stored.version,
            }
          );
          throw new DagboardChangedElsewhere();
        }
      }
      const saved = await (disallowOverwrite
        ? dagboardRepository.put(ref, dashboard, searchMetadata, {
            disallowOverwrite,
          })
        : dagboardRepository.put(ref, dashboard, searchMetadata));
      return saved?.version;
    },
    onSuccess: (
      version,
      { org, bucket, dashboardId, dashboard, searchMetadata }
    ) => {
      // The backend deleted the dagboard's snapshot, so the cached one becomes null, in one
      // render with the saved dagboard. A removed query would load again, and the page, which
      // waits for it, would unmount the dagboard meanwhile.
      notifyManager.batch(() => {
        queryClient.setQueriesData<DagResultsJson | null>(
          { queryKey: ['dashboard-snapshot', org, bucket, dashboardId] },
          () => null
        );
        // The page follows what it saved, as the version saved
        queryClient.setQueriesData<LoadedDagboard>(
          { queryKey: ['dashboard', org, bucket, dashboardId] },
          (prev) => ({
            ...prev,
            dashboard,
            searchMetadata,
            version,
            savedHere: true,
          })
        );
      });
      queryClient.removeQueries({ queryKey: ['dashboard-search-data'] });
      // The tab has work to lose now, so the browser is asked to keep it
      requestPersistence();
    },
  });
}
