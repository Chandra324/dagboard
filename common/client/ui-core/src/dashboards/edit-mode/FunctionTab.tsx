import { memo } from 'react';
import { Box, getDefaultZIndex } from '@mantine/core';

import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { useIsToolbarShown } from '../toolbar/useIsToolbarShown.ts';
import { EditModeFunctionSelectorCard } from './FunctionSelectorCard.tsx';
import { useIsLayoutOnly } from './useIsLayoutMode.ts';

/**
 * The tab's stacking: under the dialogs' overlays, which Mantine puts at 200, and its modals manager,
 * which opens the bricks' editors, at 201, so an editor dims the tab with the page and takes its
 * clicks; and over the dagboard's widgets, which each stack inside their grid item
 */
const FUNCTION_TAB_Z_INDEX = getDefaultZIndex('modal') - 1;

/**
 * The bricks' ƒx tab at the page's right edge, which lists the dagboard's Logic and Link Bricks,
 * while edit mode shows the layout with Graph off, where no graph shows them. Beside the
 * toolbar it shows once there's one to list, so a new dagboard has none sticking out of the page's
 * edge.
 */
function FunctionTab() {
  // ** global state ** //
  const isLayoutOnly = useIsLayoutOnly();
  const isToolbarShown = useIsToolbarShown();
  // A Link Brick is a function node too
  const hasBricks = useDagboardContext((s) =>
    Object.values(s.nodesById).some((node) => node.type === 'function')
  );

  if (!isLayoutOnly || (!hasBricks && isToolbarShown)) {
    return null;
  }
  return (
    <Box
      pos="fixed"
      bottom={140}
      right="var(--app-shell-aside-offset)"
      style={{ zIndex: FUNCTION_TAB_Z_INDEX }}
    >
      <EditModeFunctionSelectorCard />
    </Box>
  );
}

export default memo(FunctionTab);
