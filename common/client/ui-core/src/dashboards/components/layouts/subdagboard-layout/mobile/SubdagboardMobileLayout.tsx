import { Accordion, Box, ScrollArea } from '@mantine/core';
import { default as scrollAreaClasses } from '@microquant/ui-kit/core/common/resizable-panels/Panel.module.css';
import { cv } from '@microquant/ui-kit/core/utils/constants.ts';
import { useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { CommonLoadingScreen } from '../../../../../core/common/common-loaders/CommonLoadingScreen.tsx';
import { useDagboardContext } from '../../../../providers/DagboardProvider/DagboardProvider.tsx';
import SubdagboardMobileWrapper from './SubdagboardMobileWrapper.tsx';

interface SubdagboardMobileLayoutProps {
  children: ReactNode;
}

const SubdagboardMobileLayout = ({
  children,
}: SubdagboardMobileLayoutProps) => {
  // ** global state ** //
  const { subdag } = useSearch({
    strict: false,
  }) as { subdag: string | undefined };
  const subdagboardSelector = useDagboardContext(
    (s) => s.dashboard.settings.subdagboardSelector
  );
  const resultsByNodeId = useDagboardContext((s) => s.resultsByNodeId);
  const nodeLoadingStates = useDagboardContext((s) => s.nodeLoadingStates);
  const computeFailed = useDagboardContext(
    (s) => s.computeErrorMessage !== null
  );

  // ** local state ** //

  // ** local vars ** //
  // A selector without a result waits for it while the run goes on. Once the run ends without one,
  // as when it fails, it has none to show.
  const ended = (selectorId: number) =>
    resultsByNodeId[selectorId]?.values === undefined &&
    (computeFailed || nodeLoadingStates[selectorId] === 'idle');
  // When none has one, the page shows the dagboard itself, with its inputs, Refresh and error
  const noneToShow = subdagboardSelector.every((selector) =>
    ended(selector.id!)
  );

  // ** handlers ** //

  if (!subdag || noneToShow) {
    return children;
  } else {
    return (
      <Accordion
        defaultValue={subdag}
        styles={{
          content: {
            padding: 0,
          },
        }}
      >
        <ScrollArea
          h={cv.mainContentHeight}
          className={scrollAreaClasses.scrollareaViewport}
        >
          {subdagboardSelector.map((selector, i) => {
            // selector.id is the function node id, the value of which is {_target: "<name of sub dagboard>"} but in proto format
            const selectorOutput = resultsByNodeId[selector.id!]?.values;

            if (ended(selector.id!)) {
              return null;
            }
            if (selectorOutput === undefined) {
              return (
                <Box key={i} pos="relative" h="100%" w="100%">
                  <CommonLoadingScreen />
                </Box>
              );
            }

            return (
              <SubdagboardMobileWrapper
                key={i}
                selectorOutput={selectorOutput}
                index={i}
                singleSubdagboard={subdagboardSelector.length === 1}
              />
            );
          })}
        </ScrollArea>
      </Accordion>
    );
  }
};
export default SubdagboardMobileLayout;
