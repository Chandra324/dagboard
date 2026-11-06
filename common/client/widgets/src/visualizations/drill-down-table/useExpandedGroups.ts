import { useMemo } from 'react';
import type { MRT_ExpandedState, MRT_Updater } from 'mantine-react-table-open';

import { useViewState } from '../../shared/view-state.ts';
import { expandedState } from './groups.ts';

/**
 * The groups the table shows expanded, and how the viewer changes them. The groups the viewer
 * expanded outlive the table, which the report draws anew, so it prints them; a change to the
 * Expanded Groups setting opens the table as the setting says.
 */
export function useExpandedGroups(expandedGroups: readonly string[]): {
  expanded: MRT_ExpandedState;
  onExpandedChange: (updater: MRT_Updater<MRT_ExpandedState>) => void;
} {
  const groupsSetting = JSON.stringify(expandedGroups);
  const settingExpanded = useMemo(
    () => expandedState(expandedGroups),
    [expandedGroups]
  );
  const [viewed, setViewed] = useViewState('expanded', () => ({
    setting: groupsSetting,
    expanded: settingExpanded,
  }));
  const expanded =
    viewed.setting === groupsSetting ? viewed.expanded : settingExpanded;
  const onExpandedChange = (updater: MRT_Updater<MRT_ExpandedState>) =>
    setViewed({
      setting: groupsSetting,
      expanded: typeof updater === 'function' ? updater(expanded) : updater,
    });
  return { expanded, onExpandedChange };
}
