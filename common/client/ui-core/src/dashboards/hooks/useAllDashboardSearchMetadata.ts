import type { DagboardRepository } from '@microquant/api-core';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import { tidyTags } from '@microquant/model/dashboards/utils/tags';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';

export const allDashboardSearchMetadataQueryOptions = (
  dagboardRepository: DagboardRepository,
  org: string
) =>
  queryOptions({
    queryKey: ['dashboard-search-data', org],
    queryFn: async (): Promise<DashboardSearchData[]> => {
      const nomds = await dagboardRepository.listSummaries(org);

      return nomds
        .filter(
          (n) =>
            n.bucket !== undefined &&
            n.name !== undefined &&
            n.value !== undefined &&
            n.value?.searchMetadata !== undefined &&
            n.org !== undefined &&
            n.value?.mtimeUtc !== undefined
        )
        .map((n) => {
          const sm = n.value!.searchMetadata;

          return {
            bucket: n.bucket!,
            dashboardId: n.name!,
            org: n.org!,
            description: sm?.singleValue?.description || '',
            // Trimmed, as a dagboard saved before the Tags field trimmed them may not be
            tags: tidyTags(sm?.multiValue?.tags?.items || []),
            icon: sm?.singleValue?.icon || '',
            lastUpdated: n.value!.mtimeUtc!,
          };
        });
    },
  });

export default function useAllDashboardSearchMetadata(org: string) {
  const { dagboardRepository } = useBackend();
  return useQuery(
    allDashboardSearchMetadataQueryOptions(dagboardRepository, org)
  );
}
