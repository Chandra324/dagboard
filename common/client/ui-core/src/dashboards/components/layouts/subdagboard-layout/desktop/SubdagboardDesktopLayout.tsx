import { memo, type ReactNode } from 'react';
import { Box } from '@mantine/core';

import { CommonLoadingScreen } from '../../../../../core/common/common-loaders/CommonLoadingScreen.tsx';
import useLayoutStore from '../../../../../core/hooks/useLayoutStore.ts';
import { RendererLogger } from '../../../../../core/logging/utils/logger.ts';
import { useDagboardContext } from '../../../../providers/DagboardProvider/DagboardProvider.tsx';
import SubdagboardDesktopWrapper from './SubdagboardDesktopWrapper.tsx';

interface SubdagboardDesktopLayoutProps {
  children: ReactNode;
}

const SubdagboardDesktopLayout = ({
  children,
}: SubdagboardDesktopLayoutProps) => {
  RendererLogger().info('SubdagboardDesktopLayout');
  // ** global state ** //
  const subdagboardSelector = useDagboardContext(
    (s) => s.dashboard.settings.subdagboardSelector
  );
  const dashboardId = useDagboardContext((s) => s.dashboard.id);
  const resultsByNodeId = useDagboardContext((s) => s.resultsByNodeId);
  const nodeLoadingStates = useDagboardContext((s) => s.nodeLoadingStates);
  const isViewMode = useLayoutStore((s) => s.dashboardEditMode === undefined);
  const computeFailed = useDagboardContext(
    (s) => s.computeErrorMessage !== null
  );

  // ** local state ** //

  // ** local vars ** //
  const layout = subdagboardSelector.reduce((current, selector, i) => {
    const selectorOutput = resultsByNodeId[selector.id!]?.values;

    const noResult = selectorOutput === undefined && isViewMode;
    // The page waits for the selector's result while the run goes on. Once the run ends without one,
    // as when it fails, the root dagboard shows with its inputs, Refresh and error, and the
    // selector's side says there's no result.
    if (
      noResult &&
      !computeFailed &&
      nodeLoadingStates[selector.id!] !== 'idle'
    ) {
      return (
        <Box key={i} pos="relative" h="100%" w="100%">
          <CommonLoadingScreen />
        </Box>
      );
    }

    return (
      <SubdagboardDesktopWrapper
        key={i}
        rootDashboardId={dashboardId}
        selector={selector}
        selectorOutput={selectorOutput}
        index={i}
        noResult={noResult}
      >
        {current}
      </SubdagboardDesktopWrapper>
    );
  }, children);

  return layout;
};
export default memo(SubdagboardDesktopLayout);
