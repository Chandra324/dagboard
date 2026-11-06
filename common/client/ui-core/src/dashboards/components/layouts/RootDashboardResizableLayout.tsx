import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Flex } from '@mantine/core';
import { useSearch } from '@tanstack/react-router';
import { Resizable } from 're-resizable';

import useLayoutStore from '../../../core/hooks/useLayoutStore.ts';
import { getIsMobile } from '../../../core/utils/getIsMobile.ts';
import { getSize, type Size } from '../../gridstack/gridsize-util.ts';
import useDashboardLayout from '../../hooks/useDashboardLayout.ts';
import { DashboardResizeHandle } from './DashboardResizeHandle.tsx';

/**
 * The width of the gutter right of the dagboard that its scroll area may take, so its scrollbar
 * sits at the page's edge with the dagboard's padding left of it: none on a phone, which
 * has no gutter, or while the width's handles show in it.
 */
export const SCROLLBAR_BLEED = '--dagboard-scrollbar-bleed';

interface RootDashboardResizableLayoutProps {
  children: ReactNode;
}

/**
 * RootDashboardResizableLayout shows a resizable container
 * if we're in 'layout' mode, otherwise it's a simple box.
 * This ensures the "root dashboard" gets measured with the correct width.
 */
const RootDashboardResizableLayout = ({
  children,
}: RootDashboardResizableLayoutProps) => {
  // ** global state ** //
  const isMobile = getIsMobile();
  const { layout } = useSearch({
    strict: false,
  }) as { layout: Size | undefined };
  const dashboardInPrintMode = layout === 'report';
  const isLayoutMode = useLayoutStore(
    (state) => state.dashboardEditMode === 'layout'
  );

  // ** local state ** //
  const dbWrapperRef = useRef<HTMLDivElement>(null);

  const [dashboardDimensions, setDashboardDimensions] = useState<
    | {
        height: number;
        width: number;
      }
    | undefined
  >(undefined);

  // ** local vars ** //
  const isLayoutModeAndNotPrintMode = isLayoutMode && !dashboardInPrintMode;

  // The width the handles narrowed the dagboard to, while it's in edit mode: out of it, the
  // dagboard takes the page's width again, and the layout of that width, and not of the size it
  // was dragged to last
  const [narrowed, setNarrowed] = useState<string>();
  if (!isLayoutModeAndNotPrintMode && narrowed !== undefined) {
    setNarrowed(undefined);
    setDashboardDimensions(undefined);
  }

  // ** handlers ** //
  const [, setLayout] = useDashboardLayout();

  // ** effects ** //

  useEffect(() => {
    if (dashboardInPrintMode) {
      return;
    }
    if (dashboardDimensions) {
      const screenSize = getSize(dashboardDimensions.width);
      setLayout(screenSize);
    }
    const to = setTimeout(() => {
      setDashboardDimensions(undefined);
    }, 800);
    return () => {
      clearTimeout(to);
    };
  }, [dashboardDimensions, setLayout, layout, dashboardInPrintMode]);

  useEffect(() => {
    if (dashboardInPrintMode) {
      return;
    }
    // setTimeout(callback, 0) is needed to add the callback to the end of the call stack
    // so this is done after the component is mounted
    const to = setTimeout(() => {
      if (dbWrapperRef.current) {
        const screenSize = getSize(dbWrapperRef.current.clientWidth);
        setLayout(screenSize);
      }
    }, 0);
    return () => {
      clearTimeout(to);
    };
  }, [setLayout, dashboardInPrintMode, narrowed]);

  // As its width changes, with the window's or the split's divider
  useEffect(() => {
    const wrapper = dbWrapperRef.current;
    if (dashboardInPrintMode || !wrapper) {
      return;
    }
    let width = wrapper.clientWidth;
    const observer = new ResizeObserver(() => {
      if (wrapper.clientWidth === width) {
        return;
      }
      width = wrapper.clientWidth;
      setDashboardDimensions({ height: wrapper.clientHeight, width });
    });
    observer.observe(wrapper);
    return () => {
      observer.disconnect();
    };
  }, [dashboardInPrintMode]);

  return (
    <Box pos="relative" h="100%" w="100%">
      {dashboardDimensions && isLayoutModeAndNotPrintMode && (
        <PageDimensionsLabelOverlay dimensions={dashboardDimensions} />
      )}
      <Flex
        justify="center"
        h="100%"
        maw={`calc(100% - ${isMobile ? '0px' : 'var(--mantine-spacing-md)'})`}
        pl={isMobile ? undefined : 'md'}
        className="report-print-reset"
        __vars={{
          [SCROLLBAR_BLEED]:
            isMobile || isLayoutModeAndNotPrintMode
              ? '0px'
              : 'var(--mantine-spacing-md)',
        }}
      >
        <Resizable
          onResize={(_event, _direction, _elementRef, _delta) => {
            // we don't use the _elementRef from the onResize callback b/c
            // this doesn't account for the inner-container's margins before rendering the dashboard
            if (dbWrapperRef.current) {
              setDashboardDimensions({
                height: dbWrapperRef.current.clientHeight,
                width: dbWrapperRef.current.clientWidth,
              });
            }
          }}
          onResizeStop={(_event, _direction, elementRef) => {
            setNarrowed(elementRef.style.width);
          }}
          size={{
            width: narrowed ?? '100%',
            height: '100%',
          }}
          minWidth="250px"
          resizeRatio={[2, 1]}
          enable={
            isLayoutModeAndNotPrintMode ? { left: true, right: true } : {}
          }
          maxWidth="100%"
          handleComponent={{
            left: <DashboardResizeHandle isLeft />,
            right: <DashboardResizeHandle />,
          }}
        >
          <Box
            ref={dbWrapperRef}
            data-tour="dagboard-width"
            style={{
              height: '100%',
            }}
          >
            {children}
          </Box>
        </Resizable>
      </Flex>
    </Box>
  );
};
export default memo(RootDashboardResizableLayout);

function PageDimensionsLabelOverlay({
  dimensions,
}: {
  dimensions: { height: number; width: number };
}) {
  // Sizes in pixels, which read alike in every language
  const size = `: ${dimensions.width}px x ${dimensions.height}px`;
  return (
    <Box
      style={{
        position: 'absolute',
        zIndex: 201,
        top: '6px',
        right: '6px',
        width: 'fit-content',
      }}
    >
      <Box
        style={{
          backgroundColor: 'var(--mantine-color-bright)',
          color: 'var(--mantine-color-body)',
          fontWeight: 500,
          padding: 'var(--mantine-spacing-xs) var(--mantine-spacing-md)',
          borderRadius: 'var(--mantine-radius-md)',
          fontSize: 'var(--mantine-font-size-xs)',
        }}
      >
        <span
          style={{
            textTransform: 'uppercase',
            fontWeight: 'bold',
          }}
        >
          {getSize(dimensions.width)}
        </span>
        <span>{size}</span>
      </Box>
    </Box>
  );
}
