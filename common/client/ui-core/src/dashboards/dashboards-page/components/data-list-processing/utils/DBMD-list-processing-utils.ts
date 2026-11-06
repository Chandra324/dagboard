import { isSystemBucket, PRIVATE_BUCKET } from '@microquant/contracts/names';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';

// DBMD - Dashboard Metadata

/**
 * The dagboards whose name, description, org, bucket or a tag has the search, ignoring case and the
 * spaces around it, such as the one a phone's keyboard adds after a word it suggests.
 */
export function filterDBMDBySearchTerm(
  items: DashboardSearchData[],
  searchTerm: string
): DashboardSearchData[] {
  const q = searchTerm.trim().toLowerCase();
  if (!q) return items;

  return items.filter(
    (d) =>
      d.dashboardId.toLowerCase().includes(q) ||
      d.description.toLowerCase().includes(q) ||
      d.org.toLowerCase().includes(q) ||
      d.bucket.toLowerCase().includes(q) ||
      d.tags.some((tag) => tag.toLowerCase().includes(q))
  );
}

/**
 * The key that picks the favorite dagboards among the tags, which no tag can have, so that a
 * dagboard's own tag "favorite" is a tag like any other.
 */
export const FAVORITE_TAG = '\u0000favorite';

/**
 * The key the favorites had among the tags picked, as the list's filter stored them before
 * FAVORITE_TAG.
 */
export const OLD_FAVORITE_TAG = 'favorite';

/** The key of the group of the dagboards with no tag, which no tag can have. */
export const NO_TAG = '\u0000no-tag';

/** Whether a dagboard has `tag`, or is a favorite for the favorite tag. */
function hasTag(
  d: DashboardSearchData,
  tag: string,
  favoriteDashboards: string[]
): boolean {
  if (tag === FAVORITE_TAG) {
    return favoriteDashboards.includes(
      `dashboard:${d.org}.${d.bucket}.${d.dashboardId}`
    );
  }
  return d.tags.includes(tag);
}

/**
 * The dagboards with the tags picked: with any of them, or with all of them for `match` 'all'.
 */
export function filterDBMDByTags(
  items: DashboardSearchData[],
  selectedTags: string[],
  favoriteDashboards: string[],
  match: 'any' | 'all' = 'all'
): DashboardSearchData[] {
  if (selectedTags.length === 0) return items;
  return items.filter((d) =>
    selectedTags[match === 'any' ? 'some' : 'every']((tag) =>
      hasTag(d, tag, favoriteDashboards)
    )
  );
}

/** The tags picked, with `tag` added, or taken out where it was picked. */
export function toggleTag(selectedTags: string[], tag: string): string[] {
  return selectedTags.includes(tag)
    ? selectedTags.filter((t) => t !== tag)
    : [...selectedTags, tag];
}

/**
 * Each tag of the dagboards, with how many have it: the favorite tag first where any is a favorite,
 * then the others by name. A tag in `selectedTags` stays, with 0, where none has it, so that it can
 * be unpicked.
 */
export function countDBMDTags(
  items: DashboardSearchData[],
  favoriteDashboards: string[],
  selectedTags: string[] = []
): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const d of items) {
    for (const tag of new Set(d.tags)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const favorites = items.filter((d) =>
    hasTag(d, FAVORITE_TAG, favoriteDashboards)
  ).length;
  for (const tag of selectedTags) {
    if (tag !== FAVORITE_TAG && !counts.has(tag)) counts.set(tag, 0);
  }
  const tags = [...counts.keys()]
    .filter((tag) => tag !== FAVORITE_TAG)
    .sort((a, b) => a.localeCompare(b))
    .map((tag) => ({ tag, count: counts.get(tag)! }));
  return favorites > 0 || selectedTags.includes(FAVORITE_TAG)
    ? [{ tag: FAVORITE_TAG, count: favorites }, ...tags]
    : tags;
}

/**
 * How the list groups for the tag view: grouped by tag, the tags replace the bucket as the inner
 * grouping, under the org where the list groups by org.
 */
export function groupByForTagView(
  groupBy: (keyof DashboardSearchData)[],
  tagView: 'chips' | 'grouped' | 'hidden'
): (keyof DashboardSearchData)[] {
  return tagView === 'grouped'
    ? [...groupBy.filter((g) => g !== 'bucket' && g !== 'tags'), 'tags']
    : groupBy;
}

export function sortDBMDByField(
  items: DashboardSearchData[],
  sortBy: ('favorite' | 'name' | 'last-updated')[],
  sortDir: 'asc' | 'desc',
  favoriteDashboards: string[]
): DashboardSearchData[] {
  return [...items].sort((a, b) => {
    for (const key of sortBy) {
      let cmp = 0;
      switch (key) {
        case 'favorite': {
          const aFav = favoriteDashboards.includes(
            `dashboard:${a.org}.${a.bucket}.${a.dashboardId}`
          );
          const bFav = favoriteDashboards.includes(
            `dashboard:${b.org}.${b.bucket}.${b.dashboardId}`
          );
          cmp = (bFav ? 1 : 0) - (aFav ? 1 : 0);
          break;
        }
        case 'name':
          cmp = a.dashboardId.localeCompare(b.dashboardId);
          break;
        case 'last-updated':
          cmp =
            new Date(a.lastUpdated).getTime() -
            new Date(b.lastUpdated).getTime();
          break;
      }
      if (cmp !== 0) return sortDir === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

export interface GroupedDBMDLeafNode {
  type: 'leaf';
  leafIndex: number;
  items: DashboardSearchData[];
}

export interface GroupedDBMDGroupNode {
  type: 'group';
  key: string;
  /** For a group by tag, whose key is the tag, or NO_TAG: how many dagboards it holds */
  tag?: { count: number };
  children: GroupedDBMDNode[];
  /**
   * The space that holds the group's dagboards, which the list offers to share: on the
   * first group of its path that is one org's bucket, a bucket's group or an org's within one,
   * unless the bucket is the private one or the app's.
   */
  space?: { org: string; bucket: string };
}

export type GroupedDBMDNode = GroupedDBMDLeafNode | GroupedDBMDGroupNode;

/**
 * Groups by each field in turn. By tags, a dagboard is in the group of each of its tags, and one with
 * none in the NO_TAG group, last.
 *
 * @param firstKeys - group keys that come first, in this order, before the others in alphabetical order
 */
export function groupDBMDByField(
  items: DashboardSearchData[],
  fields: (keyof DashboardSearchData)[],
  firstKeys: string[]
): GroupedDBMDNode[] {
  let counter = 0;

  function recurse(
    data: DashboardSearchData[],
    remaining: (keyof DashboardSearchData)[],
    // whether the groups so far are by bucket, and whether one of them is a space
    byBucket = false,
    inSpace = false
  ): GroupedDBMDNode[] {
    // leaf: no more grouping
    if (remaining.length === 0) {
      return [
        {
          type: 'leaf',
          leafIndex: counter++,
          items: data,
        },
      ];
    }

    const [field, ...rest] = remaining;
    // bucket by this field
    const byTags = field === 'tags';
    const buckets: Record<string, DashboardSearchData[]> = {};
    data.forEach((d) => {
      const keys = byTags
        ? d.tags.length > 0
          ? [...new Set(d.tags)]
          : [NO_TAG]
        : [String(d[field!] ?? 'Unknown')];
      for (const k of keys) {
        (buckets[k] ||= []).push(d);
      }
    });

    // sort keys: specials first in defined order, then alpha; tags by name, with no tag last
    const keys = Object.keys(buckets).sort((a, b) => {
      if (byTags) {
        if (a === NO_TAG || b === NO_TAG) return a === NO_TAG ? 1 : -1;
        return a.localeCompare(b);
      }
      const ai = firstKeys.indexOf(a);
      const bi = firstKeys.indexOf(b);
      if (ai !== -1 || bi !== -1) {
        if (ai === -1) return 1;
        if (bi === -1) return -1;
        return ai - bi;
      }
      return a.localeCompare(b);
    });

    // recurse in that sorted order
    const nowByBucket = byBucket || field === 'bucket';
    return keys.map((key) => {
      const space = inSpace ? undefined : spaceOf(buckets[key]!, nowByBucket);
      return {
        type: 'group',
        key,
        ...(byTags && { tag: { count: buckets[key]!.length } }),
        children: recurse(
          buckets[key]!,
          rest,
          nowByBucket,
          inSpace || space !== undefined
        ),
        ...(space && { space }),
      };
    });
  }

  return recurse(items, fields);
}

// The space of a group's dagboards, grouped by bucket, when they're all in one org and the bucket
// is one that people share
function spaceOf(
  items: DashboardSearchData[],
  byBucket: boolean
): { org: string; bucket: string } | undefined {
  if (!byBucket) return undefined;
  const { org, bucket } = items[0]!;
  return items.every((d) => d.org === org) &&
    bucket !== PRIVATE_BUCKET &&
    !isSystemBucket(bucket)
    ? { org, bucket }
    : undefined;
}
