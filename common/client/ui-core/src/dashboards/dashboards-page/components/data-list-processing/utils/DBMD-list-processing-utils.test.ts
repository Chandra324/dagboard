import { PRIVATE_BUCKET } from '@microquant/contracts/names';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import { describe, expect, it } from 'vitest';

import {
  countDBMDTags,
  FAVORITE_TAG,
  filterDBMDBySearchTerm,
  filterDBMDByTags,
  groupByForTagView,
  groupDBMDByField,
  NO_TAG,
  sortDBMDByField,
  toggleTag,
  type GroupedDBMDGroupNode,
  type GroupedDBMDLeafNode,
  type GroupedDBMDNode,
} from './DBMD-list-processing-utils.ts';

/** The node, which must be a group */
function group(node: GroupedDBMDNode | undefined): GroupedDBMDGroupNode {
  if (node?.type !== 'group') throw new Error(`Not a group: ${JSON.stringify(node)}`);
  return node;
}

/** The node, which must be a leaf */
function leaf(node: GroupedDBMDNode | undefined): GroupedDBMDLeafNode {
  if (node?.type !== 'leaf') throw new Error(`Not a leaf: ${JSON.stringify(node)}`);
  return node;
}

const sampleData: DashboardSearchData[] = [
  {
    bucket: 'b1',
    dashboardId: 'dash1',
    org: 'a',
    description: 'First dashboard',
    tags: ['x', 'common'],
    icon: '',
    lastUpdated: '2025-01-01T00:00:00Z',
  },
  {
    bucket: 'b2',
    dashboardId: 'dash2',
    org: 'a',
    description: 'Second one',
    tags: ['y', 'common'],
    icon: '',
    lastUpdated: '2025-02-01T00:00:00Z',
  },
  {
    bucket: 'b1',
    dashboardId: 'Alpha',
    org: 'c',
    description: '',
    tags: [],
    icon: '',
    lastUpdated: '2025-03-01T00:00:00Z',
  },
];

const favorites = ['dashboard:a.b1.dash1'];

describe('filterDBMDBySearchTerm', () => {
  it('returns all items when searchTerm is empty', () => {
    expect(filterDBMDBySearchTerm(sampleData, '')).toHaveLength(3);
  });

  it('filters by dashboardId (case-insensitive)', () => {
    expect(filterDBMDBySearchTerm(sampleData, 'DASH')).toHaveLength(2);
  });

  it('filters by description', () => {
    expect(filterDBMDBySearchTerm(sampleData, 'second')).toEqual([
      sampleData[1],
    ]);
  });

  it('filters by tags', () => {
    expect(filterDBMDBySearchTerm(sampleData, 'common')).toHaveLength(2);
  });

  it('ignores the spaces around the search, such as the one a phone adds after a word', () => {
    expect(filterDBMDBySearchTerm(sampleData, 'one ')).toEqual([sampleData[1]]);
    expect(filterDBMDBySearchTerm(sampleData, '  second')).toEqual([
      sampleData[1],
    ]);
    expect(filterDBMDBySearchTerm(sampleData, '   ')).toHaveLength(3);
  });

  it('filters by dashboardId (exact match)', () => {
    // only the 3rd item has dashboardId "Alpha"
    expect(filterDBMDBySearchTerm(sampleData, 'Alpha')).toEqual([
      sampleData[2],
    ]);
  });

  it('filters by bucket', () => {
    // only the 2nd item lives in bucket "b2"
    expect(filterDBMDBySearchTerm(sampleData, 'b2')).toEqual([sampleData[1]]);
  });
});

describe('filterDBMDByTags', () => {
  it('returns all when no selectedTags', () => {
    expect(filterDBMDByTags(sampleData, [], favorites)).toHaveLength(3);
  });

  it('filters by single non-favorite tag', () => {
    const result = filterDBMDByTags(sampleData, ['y'], favorites);
    expect(result).toEqual([sampleData[1]]);
  });

  it('filters by multiple tags (AND logic)', () => {
    // only dash1 has both 'common' and 'x'
    expect(filterDBMDByTags(sampleData, ['common', 'x'], favorites)).toEqual([
      sampleData[0],
    ]);
  });

  it('filters by favorite special tag', () => {
    expect(filterDBMDByTags(sampleData, [FAVORITE_TAG], favorites)).toEqual([
      sampleData[0],
    ]);
  });

  it('matches any of the tags picked, for match any', () => {
    expect(filterDBMDByTags(sampleData, ['x', 'y'], favorites, 'any')).toEqual([
      sampleData[0],
      sampleData[1],
    ]);
    expect(filterDBMDByTags(sampleData, ['x', 'y'], favorites, 'all')).toEqual(
      []
    );
    expect(
      filterDBMDByTags(sampleData, [FAVORITE_TAG, 'y'], favorites, 'any')
    ).toEqual([sampleData[0], sampleData[1]]);
  });
});

describe("a dagboard's own tag favorite", () => {
  // Tagged favorite by the user, without being a favorite
  const tagged: DashboardSearchData = {
    ...sampleData[1]!,
    dashboardId: 'My fav',
    tags: ['favorite'],
  };
  const items = [sampleData[0]!, tagged];

  it('filters as a tag, and the favorites filter leaves it out', () => {
    expect(filterDBMDByTags(items, ['favorite'], favorites)).toEqual([tagged]);
    expect(filterDBMDByTags(items, [FAVORITE_TAG], favorites)).toEqual([
      sampleData[0],
    ]);
  });

  it('counts as a tag, besides the favorites', () => {
    expect(countDBMDTags(items, favorites)).toEqual([
      { tag: FAVORITE_TAG, count: 1 },
      { tag: 'common', count: 1 },
      { tag: 'favorite', count: 1 },
      { tag: 'x', count: 1 },
    ]);
  });

  it('groups as a tag', () => {
    const groups = groupDBMDByField(items, ['tags'], []);
    expect(
      groups.map((g) => (g as GroupedDBMDGroupNode).key)
    ).toEqual(['common', 'favorite', 'x']);
  });
});

describe('toggleTag', () => {
  it('picks a tag, and unpicks it again', () => {
    expect(toggleTag(['x'], 'y')).toEqual(['x', 'y']);
    expect(toggleTag(['x', 'y'], 'x')).toEqual(['y']);
  });
});

describe('countDBMDTags', () => {
  it('counts the dagboards with each tag, the favorites first and the others by name', () => {
    expect(countDBMDTags(sampleData, favorites)).toEqual([
      { tag: FAVORITE_TAG, count: 1 },
      { tag: 'common', count: 2 },
      { tag: 'x', count: 1 },
      { tag: 'y', count: 1 },
    ]);
  });

  it('leaves out the favorites where there are none, and keeps a tag picked that none has', () => {
    expect(countDBMDTags(sampleData, [], ['gone'])).toEqual([
      { tag: 'common', count: 2 },
      { tag: 'gone', count: 0 },
      { tag: 'x', count: 1 },
      { tag: 'y', count: 1 },
    ]);
    expect(countDBMDTags([], [], [FAVORITE_TAG])).toEqual([
      { tag: FAVORITE_TAG, count: 0 },
    ]);
  });

  it('counts a tag a dagboard has twice once', () => {
    expect(
      countDBMDTags([{ ...sampleData[0]!, tags: ['x', 'x'] }], [])
    ).toEqual([{ tag: 'x', count: 1 }]);
  });
});

describe('sortDBMDByField', () => {
  it('sorts by name ascending', () => {
    const sorted = sortDBMDByField(sampleData, ['name'], 'asc', favorites);
    expect(sorted.map((d) => d.dashboardId)).toEqual([
      'Alpha',
      'dash1',
      'dash2',
    ]);
  });

  it('sorts by name descending', () => {
    const sorted = sortDBMDByField(sampleData, ['name'], 'desc', favorites);
    expect(sorted.map((d) => d.dashboardId)).toEqual([
      'dash2',
      'dash1',
      'Alpha',
    ]);
  });

  it('sorts by last-updated ascending', () => {
    const sorted = sortDBMDByField(
      sampleData,
      ['last-updated'],
      'asc',
      favorites
    );
    expect(sorted.map((d) => d.lastUpdated)).toEqual([
      '2025-01-01T00:00:00Z',
      '2025-02-01T00:00:00Z',
      '2025-03-01T00:00:00Z',
    ]);
  });

  it('puts favorites first when sorting by favorite asc', () => {
    const sorted = sortDBMDByField(sampleData, ['favorite'], 'asc', favorites);
    expect(sorted[0]).toBe(sampleData[0]);
  });

  it('puts favorites last when sorting by favorite desc', () => {
    const sorted = sortDBMDByField(sampleData, ['favorite'], 'desc', favorites);
    expect(sorted[sorted.length - 1]).toBe(sampleData[0]);
  });

  it('falls back to next key when first key yields tie', () => {
    // tie on favorite then sort by name asc
    const sorted = sortDBMDByField(
      sampleData,
      ['favorite', 'name'],
      'asc',
      favorites
    );
    expect(sorted.map((d) => d.dashboardId)).toEqual([
      'dash1',
      'Alpha',
      'dash2',
    ]);
  });
});

describe('groupDBMDByField', () => {
  it('groups flat into one leaf when no fields', () => {
    const grouped = groupDBMDByField(sampleData, [], []);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]).toEqual({
      type: 'leaf',
      leafIndex: 0,
      items: sampleData,
    });
  });

  it('groups by single field', () => {
    const grouped = groupDBMDByField(sampleData, ['org'], []);
    expect(grouped.map((g) => group(g).key)).toEqual(['a', 'c']);
    // ensure leaves under each org
    expect(leaf(group(grouped[0]).children[0]).items).toEqual([
      sampleData[0],
      sampleData[1],
    ]);
    expect(leaf(group(grouped[1]).children[0]).items).toEqual([sampleData[2]]);
  });

  it('groups by two fields (org → bucket)', () => {
    const grouped = groupDBMDByField(sampleData, ['org', 'bucket'], []);
    // first level keys
    expect(grouped.map((g) => (g as GroupedDBMDGroupNode).key)).toEqual([
      'a',
      'c',
    ]);
    // under 'a', bucket keys b1 and b2
    const aChildren = group(grouped[0]).children;
    expect(aChildren.map((c) => group(c).key)).toEqual(['b1', 'b2']);
    // leaves in correct order
    expect(leaf(group(aChildren[0]).children[0]).items).toEqual([sampleData[0]]);
    expect(leaf(group(aChildren[1]).children[0]).items).toEqual([sampleData[1]]);
  });

  it('puts the first keys first, in their order', () => {
    const grouped = groupDBMDByField(
      sampleData,
      ['org', 'bucket'],
      ['b2', 'c']
    );
    expect(grouped.map((g) => (g as GroupedDBMDGroupNode).key)).toEqual([
      'c',
      'a',
    ]);
    const aChildren = group(grouped[1]).children;
    expect(aChildren.map((c) => group(c).key)).toEqual(['b2', 'b1']);
  });
});

describe('groupDBMDByField by tag', () => {
  it('puts a dagboard in the section of each of its tags, by name, and one with none under no tag, last', () => {
    const grouped = groupDBMDByField(
      sampleData,
      ['tags'],
      []
    ) as GroupedDBMDGroupNode[];
    expect(grouped.map((g) => [g.key, g.tag?.count])).toEqual([
      ['common', 2],
      ['x', 1],
      ['y', 1],
      [NO_TAG, 1],
    ]);
    expect(leaf(grouped[0]!.children[0]).items).toEqual([
      sampleData[0],
      sampleData[1],
    ]);
    expect(leaf(grouped[3]!.children[0]).items).toEqual([sampleData[2]]);
    // No section by tag is a space to share
    expect(grouped.every((g) => g.space === undefined)).toBe(true);
  });

  it('groups by tag under the org', () => {
    const grouped = groupDBMDByField(
      sampleData,
      ['org', 'tags'],
      []
    ) as GroupedDBMDGroupNode[];
    expect(
      grouped.map((g) => [
        g.key,
        (g.children as GroupedDBMDGroupNode[]).map((c) => c.key),
      ])
    ).toEqual([
      ['a', ['common', 'x', 'y']],
      ['c', [NO_TAG]],
    ]);
  });
});

describe('groupByForTagView', () => {
  it('groups by tag in place of the bucket, under the org, for the grouped view', () => {
    expect(groupByForTagView(['org', 'bucket'], 'grouped')).toEqual([
      'org',
      'tags',
    ]);
    expect(groupByForTagView(['bucket'], 'grouped')).toEqual(['tags']);
    expect(groupByForTagView([], 'grouped')).toEqual(['tags']);
  });

  it('keeps Group by as it is for the chips and with the tags hidden', () => {
    expect(groupByForTagView(['org', 'bucket'], 'chips')).toEqual([
      'org',
      'bucket',
    ]);
    expect(groupByForTagView(['bucket'], 'hidden')).toEqual(['bucket']);
  });
});

describe("groupDBMDByField's spaces, which the list shares", () => {
  const spaces = (nodes: GroupedDBMDNode[], path = ''): string[] =>
    nodes.flatMap((n) =>
      n.type === 'leaf'
        ? []
        : [
            ...(n.space
              ? [`${path}${n.key} → ${n.space.org}.${n.space.bucket}`]
              : []),
            ...spaces(n.children, `${path}${n.key}/`),
          ]
    );
  const kept = (org: string, bucket: string): DashboardSearchData => ({
    ...sampleData[0]!,
    org,
    bucket,
  });

  it("marks each org's bucket, and not the org", () => {
    expect(spaces(groupDBMDByField(sampleData, ['org', 'bucket'], []))).toEqual(
      ['a/b1 → a.b1', 'a/b2 → a.b2', 'c/b1 → c.b1']
    );
  });

  it("marks a bucket of one org's, else each org within it", () => {
    expect(spaces(groupDBMDByField(sampleData, ['bucket'], []))).toEqual([
      'b2 → a.b2',
    ]);
    expect(spaces(groupDBMDByField(sampleData, ['bucket', 'org'], []))).toEqual(
      ['b1/a → a.b1', 'b1/c → c.b1', 'b2 → a.b2']
    );
  });

  it('marks none without grouping by bucket', () => {
    expect(spaces(groupDBMDByField(sampleData, ['org'], []))).toEqual([]);
    expect(spaces(groupDBMDByField(sampleData, [], []))).toEqual([]);
  });

  it("leaves out the private bucket and the app's", () => {
    const items = [
      kept('a', PRIVATE_BUCKET),
      kept('a', '_AdminLogs'),
      kept('a', 'research'),
    ];
    expect(spaces(groupDBMDByField(items, ['org', 'bucket'], []))).toEqual([
      'a/research → a.research',
    ]);
  });
});
