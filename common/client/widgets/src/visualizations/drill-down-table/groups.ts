import type { MRT_ExpandedState } from 'mantine-react-table-open';

/** The Expanded Groups entry that expands every group. */
const ALL_GROUPS = 'all';

/**
 * The groups the table opens with expanded, by their rows' ids, from its Expanded Groups setting:
 * every group when it holds "all", and otherwise each it lists with the groups it's in, so
 * that it shows. A group's row id is its column and value, `Region:Europe`, after its parent's and
 * `>` when it's nested: `Region:Europe>Country:France`, its value as groupKey writes it.
 */
export function expandedState(groups: readonly string[]): MRT_ExpandedState {
  if (groups.includes(ALL_GROUPS)) {
    return true;
  }
  const expanded: Record<string, boolean> = {};
  for (const group of groups) {
    const parts = group.split('>');
    parts.forEach((_, i) => {
      expanded[parts.slice(0, i + 1).join('>')] = true;
    });
  }
  return expanded;
}

/**
 * The value a group's row id holds, which Expanded Groups names: a date's day as 2026-01-05 and a
 * datetime as its UTC instant, 2026-01-05T14:30:00.000Z, so that the setting names the same
 * group in any language and time zone, and other values as text.
 */
export function groupKey(type: string, value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const iso = value.toISOString();
    return type === 'date' ? iso.slice(0, 10) : iso;
  }
  return `${value}`;
}
