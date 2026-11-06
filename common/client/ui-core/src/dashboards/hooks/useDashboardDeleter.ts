import { useMutation } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import { useUserSettingsMutations } from '../../core/user-settings/hooks/useUserSettingsSaver.ts';
import { queryClient } from '../../core/utils/queryClient.tsx';
import { forgetLayout } from '../graph/layout-storage.ts';

export default function useDashboardDeleter() {
  const { dagboardRepository } = useBackend();
  const scope = useScope();
  const { setResultsCommitted } = useUserSettingsMutations();
  return useMutation({
    mutationFn: ({
      org,
      bucket,
      dashboardId,
    }: {
      org: string;
      bucket: string;
      dashboardId: string;
    }) => {
      return dagboardRepository.delete({ org, bucket, id: dashboardId });
    },
    onSuccess: (_data, { org, bucket, dashboardId }) => {
      queryClient.removeQueries({
        queryKey: ['dashboard', org, bucket, dashboardId],
      });
      // the backend deleted the dagboard's snapshot with it
      queryClient.removeQueries({
        queryKey: ['dashboard-snapshot', org, bucket, dashboardId],
      });
      queryClient.removeQueries({ queryKey: ['dashboard-search-data'] });
      // Its graph layout goes with it, so a dagboard made again under its name starts afresh
      const own = bucket === scope.privateBucket;
      forgetLayout({ org, bucket, id: dashboardId }, own);
      // So does keeping its results, which names the workspace's dagboards by their names alone:
      // a dagboard saved later under its name keeps none until the user says so
      if (own) {
        void setResultsCommitted(dashboardId, false);
      }
    },
  });
}
