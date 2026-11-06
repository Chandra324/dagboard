import { useState } from 'react';
import { useLocalStorage } from '@mantine/hooks';

import { FAVORITE_TAG } from '../../../dashboards/dashboards-page/components/data-list-processing/utils/DBMD-list-processing-utils.ts';

/**
 * Where the tags picked were stored before the favorites had FAVORITE_TAG, with "favorites" for
 * them.
 */
const OLD_TAGS_FILTER_KEY = 'tags-filter';

/** The key the favorites had among the tags picked under OLD_TAGS_FILTER_KEY. */
const OLD_FAVORITES_TAG = 'favorites';

/** The tags picked under OLD_TAGS_FILTER_KEY, with the favorites under FAVORITE_TAG. */
function oldTagsFilter(): string[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(OLD_TAGS_FILTER_KEY) ?? '[]'
    );
    return Array.isArray(stored)
      ? stored
          .filter((tag): tag is string => typeof tag === 'string')
          .map((tag) => (tag === OLD_FAVORITES_TAG ? FAVORITE_TAG : tag))
      : [];
  } catch {
    return [];
  }
}

/**
 * The tags Search's Dagboards filter has picked, with FAVORITE_TAG for the favorites, so that a
 * dagboard's own tag "favorites" is a tag like any other.
 */
export function useTagsFilter() {
  const [defaultValue] = useState(oldTagsFilter);
  return useLocalStorage<string[]>({
    key: 'dagboard-tags-filter',
    defaultValue,
    getInitialValueInEffect: false,
  });
}
