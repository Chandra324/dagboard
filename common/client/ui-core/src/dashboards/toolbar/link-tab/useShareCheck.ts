// What the Link tab asks as it opens: where the backend's storage says the dagboard lives, and
// the source the user added that it's in, when it's in one.
import type { DagboardShare } from '@microquant/api-core';
import type { Source } from '@microquant/contracts/sources';
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../../core/backend/BackendProvider.tsx';
import { rejectionMessage } from '../../../core/backend/errors.ts';
import {
  sourceOfBucket,
  useWorkspaceSources,
} from '../../../core/sources/workspace-sources.ts';

/** Where the dagboard lives, or why the storage couldn't say. */
export type Checked = { share: DagboardShare } | { failed: string };

/**
 * The source the user added that keeps `bucket`, whose dagboards live where it is rather than
 * where the workspace is. None for the workspace's own bucket, or for a source kept in the
 * browser, which has no place of its own.
 */
export function useAddedSource(bucket?: string): Source | undefined {
  const { data: listed } = useWorkspaceSources();
  const added =
    bucket === undefined ? undefined : sourceOfBucket(bucket, listed?.sources);
  return added?.kind === 'browser' ? undefined : added;
}

/**
 * Asks the storage where `dagboard` lives, the workspace's place for its own and the source's for
 * one in a source's `bucket`. It asks again each time the tab shows, and on `recheck`.
 */
export function useShareCheck(dagboard: string, bucket?: string) {
  const { storage } = useBackend();
  const check = useQuery({
    queryKey: ['share', bucket, dagboard],
    queryFn: async (): Promise<Checked> => {
      try {
        return { share: await storage!.share!(dagboard, bucket) };
      } catch (error) {
        return { failed: await rejectionMessage(error) };
      }
    },
    enabled: storage?.share !== undefined,
    staleTime: 0,
    gcTime: 0,
  });
  return {
    /** The answer, undefined while the first check is under way */
    checked: check.data,
    checking: check.isFetching,
    recheck: () => void check.refetch(),
  };
}
