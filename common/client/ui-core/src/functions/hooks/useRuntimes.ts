import type { RuntimeCatalog } from '@microquant/api-core';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';

/**
 * The key of the runtimes the catalogue lists. It isn't the environments page's key, whose queries hold
 * the gateway's ids rather than descriptors. Leave out the org to match every runtimes query.
 */
export const getRuntimesQK = (org?: string, bucket?: string, name?: string) =>
  ['runtimes', org, bucket, name].filter(Boolean);

export const runtimesQueryOptions = (
  runtimeCatalog: RuntimeCatalog,
  org: string,
  bucket: string,
  name: string
) =>
  queryOptions({
    queryKey: getRuntimesQK(org, bucket, name),
    queryFn: () => runtimeCatalog.list(org, bucket, name),
  });

export default function useRuntimes(org: string, bucket: string, name: string) {
  const { runtimeCatalog } = useBackend();
  return useQuery(runtimesQueryOptions(runtimeCatalog, org, bucket, name));
}
