import { Group } from '@mantine/core';

import RunIndicator from '../components/run/RunIndicator.tsx';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { useIsToolbarShown } from '../toolbar/useIsToolbarShown.ts';
import { RefreshDagboardButton } from './RefreshDagboardButton.tsx';

/**
 * The inputs' run status and Refresh. The dagboard's settings aren't here any more: they're in
 * the toolbar's ⋯, or the edit strip's gear without the toolbar.
 */
export const RunButtons = () => {
  const hideRefreshButton = useDagboardContext(
    (s) => s.dashboard.settings.hideRefreshButton
  );
  // The toolbar has the run status instead
  const isToolbarShown = useIsToolbarShown();

  return (
    <Group wrap="nowrap" align="flex-start">
      {!isToolbarShown && <RunIndicator />}
      {!hideRefreshButton && <RefreshDagboardButton />}
    </Group>
  );
};
