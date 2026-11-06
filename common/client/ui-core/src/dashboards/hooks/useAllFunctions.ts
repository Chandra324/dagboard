import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { listingOrg } from '../../core/tenant/scope.ts';
import { useScope } from '../../core/tenant/TenantProvider.tsx';

export default function useAllFunctions() {
  const scope = useScope();
  const { functionCatalog } = useBackend();
  return useQuery({
    queryKey: ['functions'],
    queryFn: () => functionCatalog.list(listingOrg(scope)),
  });
}
