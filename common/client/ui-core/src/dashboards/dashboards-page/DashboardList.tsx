import { t } from '@microquant/model/core/i18n/locale';
import { Grid, type MantineStyleProps } from '@mantine/core';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';

import { AnimatedCard } from '../../core/common/ActionCard.tsx';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import {
  useUserSettings,
  useUserSettingsMutations,
} from '../../core/user-settings/index.ts';
import { prettierBucket } from '../../core/utils/bucket-utils.ts';
import { useAppearance } from '../../core/appearance/hooks/useAppearance.ts';
import { useDagboardTagView } from './components/data-list-processing/hooks/useDagboardTagView.ts';
import { useDBMDListProcessingStore } from './components/data-list-processing/hooks/useDBMDListProcessingStore.ts';
import { toggleTag } from './components/data-list-processing/utils/DBMD-list-processing-utils.ts';
import { TagChip } from './components/TagChips.tsx';

interface DashboardListProps {
  dashboardSearchData: DashboardSearchData[];
  searchTerm: string;
  listIndex: number;
  px?: MantineStyleProps['px'];
}

export function DashboardList({
  dashboardSearchData,
  searchTerm,
  listIndex,
  px,
}: DashboardListProps) {
  // ** global state ** //
  const { showDashboardCardDescriptions } = useAppearance('homepage');
  // The tags show as chips that filter the list, where sections by tag don't say them already
  const [tagView] = useDagboardTagView();
  const [{ selectedTags }, update] = useDBMDListProcessingStore();
  const onTag = (tag: string) =>
    update({ selectedTags: toggleTag(selectedTags, tag) });

  const { data: favoriteDashboards = [] } = useUserSettings(
    (s) => s.favoriteDashboards
  );

  const { toggleFavoriteDashboard } = useUserSettingsMutations();

  const scope = useScope();

  return (
    <Grid px={px}>
      {dashboardSearchData.map((db, i) => {
        const bucket = db.bucket;
        const org = db.org;

        const dbHasDuplicate =
          dashboardSearchData.filter((d) => d.dashboardId === db.dashboardId)
            .length > 1;

        const titlePrefix = dbHasDuplicate ? prettierBucket(bucket) : undefined;

        const cardAttributes = {
          'data-list-index': listIndex,
          'data-card-index': i,
          className: 'dashboard-card',
        };

        return (
          <Grid.Col
            span={{ base: 6, md: 3, xl: 2 }}
            key={`${bucket}.${db.dashboardId}`}
          >
            <AnimatedCard
              data-tour={`dashboard-list-${i}`}
              {...cardAttributes}
              href={scope.links.storedDashboard(org, db.bucket, db.dashboardId)}
              icon={db.icon!}
              title={
                db.dashboardId == NEW_PAGE_ID
                  ? t('Untitled Dagboard')
                  : db.dashboardId
              }
              titlePrefix={titlePrefix}
              description={
                showDashboardCardDescriptions ? db.description : undefined
              }
              isFavorite={
                favoriteDashboards.indexOf(
                  `dashboard:${org}.${bucket}.${db.dashboardId}`
                ) >= 0
              }
              addFavorite={() =>
                toggleFavoriteDashboard(org, db.dashboardId, bucket)
              }
              tags={
                tagView === 'chips' && db.tags.length > 0
                  ? db.tags.map((tag) => (
                      <TagChip
                        key={tag}
                        tag={tag}
                        picked={selectedTags.includes(tag)}
                        onToggle={onTag}
                      />
                    ))
                  : undefined
              }
              highlight={searchTerm}
            />
          </Grid.Col>
        );
      })}
    </Grid>
  );
}
