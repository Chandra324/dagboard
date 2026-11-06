import { t } from '@microquant/model/core/i18n/locale';
import { useMemo } from 'react';
import {
  ActionIcon,
  Group,
  SegmentedControl,
  Stack,
  Tooltip,
} from '@mantine/core';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { CustomMultiSelect } from '@microquant/ui-kit/core/custom/CustomMultiSelect.tsx';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';
import { SEARCH_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { listingOrg } from '../../../../core/tenant/scope.ts';
import { useScope } from '../../../../core/tenant/TenantProvider.tsx';
import useAllDashboardSearchMetadata from '../../../hooks/useAllDashboardSearchMetadata.ts';
import { DataProcessingButton } from './DataProcessingButton.tsx';
import { useDagboardGroupings } from './hooks/useDagboardGroupings.ts';
import { useDagboardTagView } from './hooks/useDagboardTagView.ts';
import { useDBMDListProcessingStore } from './hooks/useDBMDListProcessingStore.ts';
import { FAVORITE_TAG } from './utils/DBMD-list-processing-utils.ts';

export const DBMDListProcessingControls = () => {
  // ** global state ** //
  const scope = useScope();

  const [
    { searchTerm, selectedTags, tagMatch, sortBy, sortDir, groupBy },
    update,
  ] = useDBMDListProcessingStore();
  const [tagView, setTagView] = useDagboardTagView();
  const groupings = useDagboardGroupings();

  const { data: DBMD = [] } = useAllDashboardSearchMetadata(listingOrg(scope));

  // ** local state ** //
  const allTags = useMemo(() => {
    const set = new Set(DBMD.flatMap((d) => d.tags));
    // The favorites under the name the chip bar gives them, and a dagboard's own tag favorite as
    // the tag it is
    return [{ value: FAVORITE_TAG, label: t('Favorites') }, ...set];
  }, [DBMD]);

  // ** local vars ** //
  // What the sort direction button does: it turns the direction around
  const sortDirLabel =
    sortDir === 'asc' ? t('Sort descending') : t('Sort ascending');

  // ** handlers ** //

  return (
    <Stack>
      <CustomTextInput
        placeholder={t('Search dagboards...')}
        value={searchTerm}
        onChange={(e) => update({ searchTerm: e.currentTarget.value })}
        leftSection={<CustomIconWrapper icon={SEARCH_ICON} size="sm" />}
      />

      <Group flex="0 0 auto">
        <DataProcessingButton
          icon={
            sortDir === 'asc'
              ? 'tabler:sort-descending'
              : 'tabler:sort-ascending'
          }
          label={t('Sort by')}
          count={sortBy.length}
        >
          <CustomMultiSelect
            value={sortBy}
            data={[
              { value: 'last-updated', label: t('Last Updated') },
              { value: 'name', label: t('Name') },
              { value: 'favorite', label: t('Favorite') },
            ]}
            onChange={(value) =>
              update({ sortBy: value as ('last-updated' | 'name')[] })
            }
            rightSection={
              <Tooltip label={sortDirLabel}>
                <ActionIcon
                  onClick={() =>
                    update({
                      sortDir: sortDir === 'asc' ? 'desc' : 'asc',
                    })
                  }
                  aria-label={sortDirLabel}
                >
                  <CustomIconWrapper
                    icon={
                      sortDir === 'asc'
                        ? 'tabler-sort-descending'
                        : 'tabler-sort-ascending'
                    }
                    size="sm"
                  />
                </ActionIcon>
              </Tooltip>
            }
            comboboxProps={{ withinPortal: false }}
          />
        </DataProcessingButton>

        <DataProcessingButton
          icon="tabler:list-tree"
          label={t('Group by')}
          count={groupBy.length}
        >
          <CustomMultiSelect
            value={groupBy}
            data={groupings}
            onChange={(value) =>
              update({ groupBy: value as (keyof DashboardSearchData)[] })
            }
            comboboxProps={{ withinPortal: false }}
          />
        </DataProcessingButton>

        {/* The tags as chips or as sections, for this session; the appearance has the default */}
        {tagView !== 'hidden' && (
          <SegmentedControl
            size="xs"
            aria-label={t('Tags')}
            data={[
              { value: 'chips', label: t('Tag chips') },
              { value: 'grouped', label: t('By tag') },
            ]}
            value={tagView}
            onChange={(value) => setTagView(value as 'chips' | 'grouped')}
          />
        )}

        <DataProcessingButton
          icon="tabler:filter"
          label={t('Filter by')}
          count={selectedTags.length}
        >
          <Stack gap={0}>
            <CustomMultiSelect
              data={allTags}
              value={selectedTags}
              onChange={(value) => update({ selectedTags: value })}
              comboboxProps={{ withinPortal: false }}
            />
            {selectedTags.length > 1 && (
              <SegmentedControl
                size="xs"
                aria-label={t('Match')}
                data={[
                  { value: 'any', label: t('Any of them') },
                  { value: 'all', label: t('All of them') },
                ]}
                value={tagMatch}
                onChange={(value) =>
                  update({ tagMatch: value as 'any' | 'all' })
                }
              />
            )}
          </Stack>
        </DataProcessingButton>
      </Group>
    </Stack>
  );
};
