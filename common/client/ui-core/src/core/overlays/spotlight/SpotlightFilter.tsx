import { t } from '@microquant/model/core/i18n/locale';
import { MultiSelect } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import useLayoutStore from '../../hooks/useLayoutStore.ts';
import { useTagsFilter } from '../hooks/useTagsFilter.ts';
import { listingOrg } from '../../tenant/scope.ts';
import { useScope } from '../../tenant/TenantProvider.tsx';
import useAllDashboardSearchMetadata from '../../../dashboards/hooks/useAllDashboardSearchMetadata.ts';
import { FAVORITE_TAG } from '../../../dashboards/dashboards-page/components/data-list-processing/utils/DBMD-list-processing-utils.ts';

export const SpotlightFilter = () => {
  // ** global state ** //
  const searchType = useLayoutStore((state) => state.spotlightSearchType);
  const [tagsFilter, setTagsFilter] = useTagsFilter();
  const { data: dashboardSearchData = [] } = useAllDashboardSearchMetadata(
    listingOrg(useScope())
  );

  // ** local state ** //

  // ** local vars ** //
  const displayFilter = searchType === 'dashboards';
  // Every dagboard's tags, and the ones picked: one no dagboard has any more, such as after the
  // only dagboard with it is deleted, still shows, so it can be cleared. The favorites come
  // first, under the name the Dagboards page gives them, and a dagboard's own tag "favorites" is
  // the tag it is
  const allTags = [
    { value: FAVORITE_TAG, label: t('Favorites') },
    ...new Set(
      [
        ...dashboardSearchData.flatMap(({ tags }) => tags),
        ...tagsFilter,
      ].filter((tag) => tag !== FAVORITE_TAG)
    ),
  ];

  // ** handlers ** //
  return displayFilter ? (
    <MultiSelect
      px="md"
      py="xs"
      leftSection={<CustomIcon icon="tabler:filter" />}
      value={tagsFilter}
      data={allTags}
      onChange={setTagsFilter}
      placeholder={t('Tags')}
      aria-label={t('Tags')}
      data-testid="dagboard-tags-filter"
      clearButtonProps={{ 'aria-label': t('Clear selection') }}
      clearable
      comboboxProps={{ zIndex: 10000 }}
    />
  ) : null;
};
