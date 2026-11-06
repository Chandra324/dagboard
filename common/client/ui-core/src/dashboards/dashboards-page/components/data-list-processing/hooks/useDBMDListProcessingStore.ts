import { useCallback, useMemo } from 'react';
import { useLocalStorage } from '@mantine/hooks';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import { create } from 'zustand';

import {
  FAVORITE_TAG,
  OLD_FAVORITE_TAG,
} from '../utils/DBMD-list-processing-utils.ts';
import { useDagboardGroupings } from './useDagboardGroupings.ts';

export type DBMDProcessingStoreState = {
  searchTerm: string;
  selectedTags: string[];
  /** Whether several tags picked match the dagboards with any of them, or only those with all */
  tagMatch: 'any' | 'all';
  sortBy: ('last-updated' | 'name' | 'favorite')[];
  sortDir: 'asc' | 'desc';
  groupBy: (keyof DashboardSearchData)[];
};

type DBMDProcessingLocalStorageState = Omit<
  DBMDProcessingStoreState,
  'searchTerm'
> & {
  /**
   * Whether the favorites picked are FAVORITE_TAG. Stored without it, "favorite" among the
   * tags picked is the favorites, since no tag could be picked under that name then.
   */
  favoritesKey?: true;
};

/** The state stored, with the favorites picked under FAVORITE_TAG. */
function withFavoritesKey(
  state: DBMDProcessingLocalStorageState
): DBMDProcessingLocalStorageState {
  if (state.favoritesKey) return state;
  return {
    ...state,
    selectedTags: (state.selectedTags ?? []).map((tag) =>
      tag === OLD_FAVORITE_TAG ? FAVORITE_TAG : tag
    ),
    favoritesKey: true,
  };
}

const initialLocalStorageState: DBMDProcessingLocalStorageState = {
  favoritesKey: true,
  selectedTags: [],
  tagMatch: 'any',
  sortBy: ['favorite', 'name'],
  sortDir: 'asc',
  groupBy: ['org', 'bucket'],
} as const;

interface SearchTermState {
  searchTerm: string;
  setSearchTerm: (t: string) => void;
}

export const useSearchTermStore = create<SearchTermState>((set) => ({
  searchTerm: '',
  setSearchTerm: (t) => set({ searchTerm: t }),
}));

export const useDBMDListProcessingStore = (): readonly [
  DBMDProcessingStoreState,
  (val: Partial<DBMDProcessingStoreState>) => void,
] => {
  const [stored, setLocalStorageState] =
    useLocalStorage<DBMDProcessingLocalStorageState>({
      key: 'dashboard-filter',
      defaultValue: initialLocalStorageState,
      getInitialValueInEffect: false,
    });
  const {
    groupBy: initGroupBy,
    favoritesKey: _favoritesKey,
    ...restLocalStorageState
  } = withFavoritesKey(stored);

  const { searchTerm, setSearchTerm } = useSearchTermStore();
  // The stored groups that the Group by picker offers here, which an edition's own may not be
  const groupings = useDagboardGroupings();

  const state = useMemo(
    () => ({
      ...restLocalStorageState,
      // What a state stored before Any and All were added lacks
      tagMatch:
        restLocalStorageState.tagMatch ?? initialLocalStorageState.tagMatch,
      groupBy: initGroupBy.filter((g) =>
        groupings.some(({ value }) => value === g)
      ),
      searchTerm,
    }),
    [restLocalStorageState, searchTerm, initGroupBy, groupings]
  );

  const update = useCallback(
    (val: Partial<DBMDProcessingStoreState>) => {
      if ('searchTerm' in val && val.searchTerm !== undefined) {
        const { searchTerm, ...rest } = val;
        setSearchTerm(searchTerm);

        if (Object.keys(rest).length === 0) {
          return;
        }

        setLocalStorageState((prev) => ({
          ...withFavoritesKey(prev),
          ...rest,
        }));
      } else {
        setLocalStorageState((prev) => ({
          ...withFavoritesKey(prev),
          ...val,
        }));
      }
    },
    [setLocalStorageState, setSearchTerm]
  );

  return [state, update] as const;
};
