import { memo } from 'react';
import { Divider } from '@mantine/core';
import {
  PanelResizeHandle as BasePanelResizeHandle,
  type PanelResizeHandleProps as BasePanelResizeHandleProps,
} from 'react-resizable-panels';

import { cv } from '../../utils/constants.ts';
import CustomIconWrapper from '../../custom/CustomIcon.tsx';
import classes from './Panel.module.css';
import { useResizablePanelContext } from './store/ResizablePanelProvider.tsx';

type PanelResizeHandleProps = BasePanelResizeHandleProps & {
  alwaysShow?: boolean;
  /** The handle's name for a screen reader, from what it resizes, such as "Resize the console". */
  label: string;
} & (
    | {
        orientation: 'horizontal';
        adjacentPanelIds: {
          top: string;
          bottom: string;
        };
      }
    | {
        orientation: 'vertical';
        adjacentPanelIds: {
          left: string;
          right: string;
        };
      }
  );

const PanelResizeHandle = ({
  orientation,
  adjacentPanelIds,
  alwaysShow = false,
  label,
}: PanelResizeHandleProps) => {
  // ** global state ** //
  const panelCollapsedStates = useResizablePanelContext(
    (state) => state.panelCollapsedStates
  );
  const expandPanel = useResizablePanelContext((state) => state.expandPanel);

  // ** local state ** //

  // ** local vars ** //
  const isVertical = orientation === 'vertical';
  const adjacentPanelIsCollapsed = Object.values(adjacentPanelIds).some(
    (panelId) => panelCollapsedStates[panelId]
  );
  let rightPanelIsCollapsed = false;
  let leftPanelIsCollapsed = false;
  let bottomPanelIsCollapsed = false;
  let topPanelIsCollapsed = false;

  if (orientation === 'vertical') {
    rightPanelIsCollapsed =
      panelCollapsedStates[adjacentPanelIds.right || ''] || false;
    leftPanelIsCollapsed =
      panelCollapsedStates[adjacentPanelIds.left || ''] || false;
  } else {
    bottomPanelIsCollapsed =
      panelCollapsedStates[adjacentPanelIds.bottom || ''] || false;
    topPanelIsCollapsed =
      panelCollapsedStates[adjacentPanelIds.top || ''] || false;
  }

  // ** handlers ** //
  const handleExpandAdjacentCollapsedPanel = () => {
    Object.values(adjacentPanelIds).forEach((panelId) => {
      if (panelCollapsedStates[panelId]) {
        expandPanel(panelId);
      }
    });
  };
  return (
    <BasePanelResizeHandle
      aria-label={label}
      style={{
        display: 'flex',
        position: 'relative',
        width: isVertical ? 'var(--mantine-spacing-md)' : '100%',
        height: isVertical ? '100%' : 'var(--mantine-spacing-md)',
        flexDirection: isVertical ? 'row' : 'column',
        justifyContent:
          rightPanelIsCollapsed || bottomPanelIsCollapsed
            ? 'flex-end'
            : leftPanelIsCollapsed || topPanelIsCollapsed
              ? 'flex-start'
              : 'center',
        overflow: 'hidden',
      }}
      className={classes.handle}
      onDoubleClick={handleExpandAdjacentCollapsedPanel}
    >
      <Divider
        orientation={orientation}
        h={isVertical ? '100%' : undefined}
        size="sm"
        sx={{
          borderColor:
            adjacentPanelIsCollapsed || alwaysShow ? cv.border : 'transparent',
        }}
      />
      <CustomIconWrapper
        icon={
          isVertical ? 'fa6-solid:grip-lines-vertical' : 'fa6-solid:grip-lines'
        }
        style={{
          visibility:
            adjacentPanelIsCollapsed || alwaysShow ? 'visible' : undefined,
          position: 'absolute',
          top: bottomPanelIsCollapsed
            ? '75%'
            : topPanelIsCollapsed
              ? '25%'
              : '50%',
          left: rightPanelIsCollapsed
            ? '75%'
            : leftPanelIsCollapsed
              ? '25%'
              : '50%',
          transform: 'translate(-50%, -50%)',
        }}
        className="resize-handle-icon"
        color={cv.border}
        sx={(_, u) => ({
          [u.dark]: {
            background: 'var(--mantine-color-body)',
          },
          [u.light]: {
            background: 'var(--mantine-color-default)',
          },
        })}
      />
    </BasePanelResizeHandle>
  );
};

export default memo(PanelResizeHandle);
