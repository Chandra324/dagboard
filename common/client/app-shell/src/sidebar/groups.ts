// The sidebar's groups of favorites and recent ones, as Settings → Home's "Favorites and
// recent in the sidebar" says: mixed, the default, has one group per kind, Dagboards, Bricks and
// Link Bricks, each with its favorites first, by title, then the ones opened last that aren't
// favorites, newest first, up to the count Settings → Home sets; favorites only and recent only
// have the same groups with one of the two, a favorite still starred among the recent ones; and
// separate has Favorites, the starred dagboards then bricks, above the recent groups, as before.
// A group with nothing to list is hidden, but for the dagboards' "None yet" while the
// workspace has none at all, and separate's recent groups, which say none yet as before. The
// sidebar and its rail show the same groups.
import { t } from '@microquant/model/core/i18n/locale';
import type { SidebarLists } from '../home/settings.ts';
import type { GroupKind, Listed, RecentItem } from './useRecentItems.ts';

const noneYet = () => t('None yet.');

export interface SidebarGroup {
  title: string;
  /** What it lists, which gives its icon in the rail: Favorites has the star. */
  kind: GroupKind | 'favorites';
  /** Undefined while the lists they're found in load. */
  items: RecentItem[] | undefined;
  /** What it says while it has none. */
  empty?: string;
  /** Whether its favorites' stars always show, as it lists other ones too: in mixed and recent only. */
  marked?: boolean;
}

const KINDS: GroupKind[] = ['dagboards', 'bricks', 'links'];

/** Each kind's group's titles, in each mode that has one group per kind. */
const TITLES: Record<Exclude<SidebarLists, 'separate'>, Record<GroupKind, () => string>> = {
  mixed: { dagboards: () => t('Dagboards'), bricks: () => t('Bricks'), links: () => t('Link Bricks') },
  favorites: { dagboards: () => t('Favorite dagboards'), bricks: () => t('Favorite bricks'), links: () => t('Favorite Link Bricks') },
  recent: { dagboards: () => t('Recent dagboards'), bricks: () => t('Recent bricks'), links: () => t('Recent Link Bricks') },
};

const ofKind = (items: RecentItem[] | undefined, kind: GroupKind) => items?.filter((item) => item.kind === kind);
const notStarred = (items: RecentItem[] | undefined) => items?.filter((item) => !item.starred);

/**
 * The groups the sidebar shows, in their order, in the mode `lists`, with `shown` recent ones of
 * each kind at most: the workspace's `dagboards`, and its `bricks`, Logic and Link Bricks.
 */
export function sidebarGroups(lists: SidebarLists, shown: number, dagboards: Listed & { none: boolean }, bricks: Listed): SidebarGroup[] {
  const favorites = (kind: GroupKind) => ofKind((kind === 'dagboards' ? dagboards : bricks).favorites, kind);
  const recent = (kind: GroupKind) => ofKind((kind === 'dagboards' ? dagboards : bricks).recent, kind);
  if (lists === 'separate') {
    return separateGroups(shown, favorites, recent);
  }
  const listed = (kind: GroupKind): RecentItem[] | undefined => {
    if (lists === 'favorites') {
      return favorites(kind);
    }
    if (lists === 'recent') {
      return recent(kind)?.slice(0, shown);
    }
    const [starred, opened] = [favorites(kind), notStarred(recent(kind))];
    return starred && opened && [...starred, ...opened.slice(0, shown)];
  };
  return KINDS.flatMap((kind): SidebarGroup[] => {
    const items = listed(kind);
    // The line that says the workspace has none, where the group would list one
    const empty = kind === 'dagboards' && dagboards.none && (lists !== 'recent' || shown > 0) ? noneYet() : undefined;
    if (items === undefined || (items.length === 0 && empty === undefined)) {
      return [];
    }
    return [{ title: TITLES[lists][kind](), kind, items, empty, marked: lists !== 'favorites' }];
  });
}

/** Favorites, while there are some, then the recent groups that leave them out, as before. */
function separateGroups(
  shown: number,
  favorites: (kind: GroupKind) => RecentItem[] | undefined,
  recent: (kind: GroupKind) => RecentItem[] | undefined,
): SidebarGroup[] {
  const starred = KINDS.map(favorites);
  const all = starred.every((list) => list !== undefined) ? starred.flatMap((list) => list!) : undefined;
  const groups: SidebarGroup[] = all !== undefined && all.length > 0 ? [{ title: t('Favorites'), kind: 'favorites', items: all }] : [];
  if (shown === 0) {
    return groups;
  }
  const [dagboards, bricks, links] = KINDS.map((kind) => notStarred(recent(kind))?.slice(0, shown));
  const [starredDagboards, starredBricks] = starred;
  // Not while each one opened last is under Favorites, where it would say none yet
  if (!starredDagboards?.length || dagboards?.length !== 0) {
    groups.push({ title: TITLES.recent.dagboards(), kind: 'dagboards', items: dagboards, empty: noneYet() });
  }
  if (!starredBricks?.length || bricks?.length !== 0) {
    groups.push({ title: TITLES.recent.bricks(), kind: 'bricks', items: bricks, empty: links?.length ? undefined : noneYet() });
  }
  if (links?.length) {
    groups.push({ title: TITLES.recent.links(), kind: 'links', items: links });
  }
  return groups;
}
