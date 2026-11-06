import { useMemo } from 'react';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';

import { useScope } from '../../../../../core/tenant/TenantProvider.tsx';
import {
  filterDBMDBySearchTerm,
  filterDBMDByTags,
  groupByForTagView,
  groupDBMDByField,
  sortDBMDByField,
  type GroupedDBMDNode,
} from '../utils/DBMD-list-processing-utils.ts';
import type { DagboardTagView } from './useDagboardTagView.ts';
import type { DBMDProcessingStoreState } from './useDBMDListProcessingStore.ts';

export function useProcessedDBMDList(
  raw: DashboardSearchData[],
  params: DBMDProcessingStoreState,
  favoriteDashboards: string[],
  tagView: DagboardTagView = 'chips'
): GroupedDBMDNode[] {
  const { searchTerm, selectedTags, tagMatch, sortBy, sortDir, groupBy } =
    params;
  // the root org's dashboards, then the private ones, come first
  const { rootOrg, privateBucket } = useScope();

  const result = useMemo(() => {
    let items: DashboardSearchData[] | GroupedDBMDNode[] = raw;

    items = filterDBMDBySearchTerm(items, searchTerm);

    items = filterDBMDByTags(items, selectedTags, favoriteDashboards, tagMatch);

    items = sortDBMDByField(items, sortBy, sortDir, favoriteDashboards);

    items = groupDBMDByField(items, groupByForTagView(groupBy, tagView), [
      rootOrg,
      privateBucket,
    ]);

    return items;
  }, [
    raw,
    searchTerm,
    selectedTags,
    tagMatch,
    sortBy,
    sortDir,
    groupBy,
    tagView,
    favoriteDashboards,
    rootOrg,
    privateBucket,
  ]);

  return result;
}
