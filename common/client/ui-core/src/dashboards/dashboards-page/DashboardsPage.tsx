import { useCallback, useMemo } from 'react';
import { Box, Grid, Group, Skeleton, Stack } from '@mantine/core';

import { WorkspaceButtons } from '../../core/bundles/WorkspaceButtons.tsx';
import {
  useHeaderShown,
  useInitializedLayoutStore,
} from '../../core/hooks/useLayoutStore.ts';
import { listingOrg } from '../../core/tenant/scope.ts';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import { useUserSettings } from '../../core/user-settings/index.ts';
import useAllDashboardSearchMetadata from '../hooks/useAllDashboardSearchMetadata.ts';
import DataListProcessing from './components/data-list-processing/DataListProcessing.tsx';
import { useDagboardTagView } from './components/data-list-processing/hooks/useDagboardTagView.ts';
import { useDashboardsPageKeybindings } from './components/data-list-processing/hooks/useDashboardsPageKeybindings.ts';
import { useDBMDListProcessingStore } from './components/data-list-processing/hooks/useDBMDListProcessingStore.ts';
import { useProcessedDBMDList } from './components/data-list-processing/hooks/useProcessedDBMDList.ts';
import {
  countDBMDTags,
  filterDBMDBySearchTerm,
  filterDBMDByTags,
  toggleTag,
} from './components/data-list-processing/utils/DBMD-list-processing-utils.ts';
import { DashboardsEmpty } from './components/DashboardsEmpty.tsx';
import { GroupedDBMDAccordionsWrapper } from './components/GroupedDBMDAccordions.tsx';
import { TagChipBar } from './components/TagChips.tsx';

export default function DashboardsPage() {
  // ** global state ** //
  const { data: DBMD = [], status } = useAllDashboardSearchMetadata(
    listingOrg(useScope())
  );
  const { data: favoriteDashboards = [] } = useUserSettings(
    (s) => s.favoriteDashboards
  );

  const [processingState, update] = useDBMDListProcessingStore();
  const [tagView] = useDagboardTagView();
  const headerShown = useHeaderShown();

  // ** local state ** //
  const processed = useProcessedDBMDList(
    DBMD,
    processingState,
    favoriteDashboards,
    tagView
  );

  // **  local vars ** //
  const { searchTerm, selectedTags, tagMatch } = processingState;
  // The tags of the dagboards the search leaves, which the chip bar counts
  const tagCounts = useMemo(
    () =>
      tagView === 'chips'
        ? countDBMDTags(
            filterDBMDBySearchTerm(DBMD, searchTerm),
            favoriteDashboards,
            selectedTags
          )
        : [],
    [tagView, DBMD, searchTerm, favoriteDashboards, selectedTags]
  );
  // How many dagboards the search and the tags picked leave, which says whether the list is empty
  //
  const matching = useMemo(
    () =>
      filterDBMDByTags(
        filterDBMDBySearchTerm(DBMD, searchTerm),
        selectedTags,
        favoriteDashboards,
        tagMatch
      ).length,
    [DBMD, searchTerm, selectedTags, favoriteDashboards, tagMatch]
  );

  // ** handlers ** //
  const handleSearchChange = useCallback(
    (value: string) => {
      update({ searchTerm: value });

      if (value.length > 0) {
        setTimeout(() => {
          // focus first dashboard card
          const el = document.querySelector<HTMLElement>('.dashboard-card');
          if (el && el instanceof HTMLElement) {
            el.focus();
          }
        }, 10);
      }
    },
    [update]
  );

  // ** effects ** //
  useDashboardsPageKeybindings(processed, searchTerm, handleSearchChange);

  useInitializedLayoutStore(
    {
      dataListProcessingType: 'dashboards',
    },
    ['dataListProcessingType']
  );

  return (
    <Stack gap={5}>
      {headerShown ? (
        <WorkspaceButtons />
      ) : (
        // The list's controls, which the header has, and which a page without it shows here
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <Box pl="sm" pt="sm">
            <DataListProcessing />
          </Box>
          <WorkspaceButtons />
        </Group>
      )}
      {status === 'pending' ? (
        <DashboardsSectionSkeleton />
      ) : (
        <>
          <TagChipBar
            counts={tagCounts}
            selectedTags={selectedTags}
            tagMatch={tagMatch}
            onToggle={(tag) =>
              update({ selectedTags: toggleTag(selectedTags, tag) })
            }
            onClear={() => update({ selectedTags: [] })}
            onMatch={(match) => update({ tagMatch: match })}
          />
          {status === 'success' && matching === 0 ? (
            <DashboardsEmpty
              dagboards={DBMD.length}
              onClear={() => update({ searchTerm: '', selectedTags: [] })}
            />
          ) : (
            <GroupedDBMDAccordionsWrapper
              data={processed}
              searchTerm={searchTerm}
            />
          )}
        </>
      )}
    </Stack>
  );
}

const DashboardsSectionSkeleton = () => {
  return (
    <Grid>
      {[...Array(6)].map((_, i) => (
        <Grid.Col key={i} span={{ base: 6, md: 3, xl: 2 }}>
          <Skeleton height={200} />
        </Grid.Col>
      ))}
    </Grid>
  );
};
