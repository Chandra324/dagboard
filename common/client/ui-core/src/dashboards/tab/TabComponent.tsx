import { memo } from 'react';
import { Box, Card, Divider, Group, Space, Stack } from '@mantine/core';
import type {
  InputWidgetNode,
  VizWidgetNode,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { useSearch } from '@tanstack/react-router';

import { useIsEmptyDagboard } from '../components/EmptyDagboard.tsx';
import { useReportPage } from '../components/print-mode/hooks/useReportPage.ts';
import { useIsLayoutMode } from '../edit-mode/useIsLayoutMode.ts';
import { SCREEN_SIZES, type Size } from '../gridstack/gridsize-util.ts';
import {
  ReactGridstack,
  type GridItemProps,
} from '../gridstack/ReactGridstack.tsx';
import BackgroundDots from '../output-panel/BackgroundDots.tsx';
import OutputPanelComponent from '../output-panel/OutputPanelComponent.tsx';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { movedWidgetLayouts } from '../utils/layout-util.ts';
import InputWidget from '../widgets/inputs/InputWidget.tsx';
import { useInputWidgetDrop } from '../widgets/inputs/input-widget-drag.ts';
import { DROP_TARGET } from '../drop-target.ts';

interface DashboardTabProps {
  tabId: string;
  tabIndex: number;
}

function DashboardTab({ tabId, tabIndex }: DashboardTabProps) {
  const putInputWidgetOnEnd = useDagboardContext((s) => s.putInputWidgetOnEnd);
  const tab = useDagboardContext((s) => s.tabsById[tabId]!);
  const inputWidgetIds = tab.inputWidgetIds;
  const nodesById = useDagboardContext((s) => s.nodesById);
  const updateVizWidget = useDagboardContext((s) => s.updateVizWidget);
  const createNewPanel = useDagboardContext((s) => s.createNewPanel);
  const moveVizWidgetPanel = useDagboardContext((s) => s.moveVizWidgetPanel);
  const isRootDagboard = useDagboardContext((s) => s.isRootDagboard);
  const { contentWidth: forcedPanelWidth } = useReportPage();
  const layoutMode = useIsLayoutMode();

  const { layout = 'xl' } = useSearch({
    strict: false,
  }) as { layout: Size | undefined };
  const dashboardInPrintMode = layout === 'report';

  const isLayoutMode = isRootDagboard && layoutMode;
  // An empty dagboard's one + is the page's
  const isEmpty = useIsEmptyDagboard(tabIndex);
  const { over, handlers: dropHandlers } = useInputWidgetDrop(isLayoutMode, (widgetId) =>
    putInputWidgetOnEnd(widgetId, { level: 'tab', tabId })
  );

  const panelMaxWidth = SCREEN_SIZES[layout!]!.maxWidth;

  return (
    <div
      data-tour={`tab-input-widgets`}
      style={{
        ...(over ? DROP_TARGET : undefined),
        paddingTop:
          '1px' /* Without this, we cannot drag input widgets into tabs (specifically, above the 1st panel) for some reason */,
      }}
      {...dropHandlers}
    >
      {/* TAB INPUT PANEL */}
      {!isLayoutMode && inputWidgetIds.length === 0 ? null : (
        <div
          data-tour={`tab-input-widgets-container`}
          className="display-none-during-browser-print"
          style={{
            paddingBottom: '0px',
            paddingTop: '12px',
            paddingLeft: '12px',
            paddingRight: '12px',
          }}
        >
          {inputWidgetIds.length > 0 && (
            <Group>
              {inputWidgetIds.map((widgetId) => {
                const inputWidget = nodesById[widgetId] as InputWidgetNode;
                return (
                  <InputWidget
                    key={widgetId}
                    inputWidget={inputWidget}
                    widgetId={widgetId}
                  />
                );
              })}
            </Group>
          )}
        </div>
      )}

      <Stack>
        {/* TAB OUTPUT PANELS */}
        {tab.outputPanelIds.map((outputPanelId, idx) => {
          return (
            <Box key={outputPanelId} maw={panelMaxWidth} m="auto" w="100%">
              {idx > 0 && !isLayoutMode && !dashboardInPrintMode && (
                <Divider className="display-none-during-browser-print" />
              )}
              <OutputPanelComponent
                outputPanelId={outputPanelId}
                index={idx}
                tabIndex={tabIndex}
              />
            </Box>
          );
        })}

        {/* TAB NEW PANEL */}
        {isLayoutMode && !isEmpty && (
          <Box maw={panelMaxWidth} m="auto" w="100%">
            <Card
              data-tour="new-output-panel"
              shadow="sm"
              radius="md"
              withBorder
              mx="auto"
              w={dashboardInPrintMode ? `${forcedPanelWidth}in` : undefined}
            >
              <div style={{ position: 'relative', paddingBottom: '20px' }}>
                {/* Where a widget dragged here gets a new panel. The +'s menu adds a Viz Brick
                    in a new panel here */}
                <BackgroundDots forcedSize={layout!} />
                <ReactGridstack
                  id={'add-new-panel' + tabIndex}
                  items={[]}
                  forcedSize={layout!}
                  updateNodes={(size, layout) => {
                    const layoutsById = layout.reduce(
                      (m: Record<string, GridItemProps>, l) => {
                        m[l.id] = l;
                        return m;
                      },
                      {}
                    );
                    Object.entries(layoutsById).forEach(
                      ([nodeIdStr, layout]) => {
                        const nodeId = parseInt(nodeIdStr);
                        const vizWidget = nodesById[nodeId] as VizWidgetNode;
                        const outputPanelId = createNewPanel(tabId);
                        moveVizWidgetPanel(nodeId, outputPanelId);
                        // Alone in its new panel: at its top left in the other sizes
                        updateVizWidget(nodeId, {
                          layouts: movedWidgetLayouts(
                            vizWidget.layouts,
                            [],
                            size,
                            {
                              col: layout.x,
                              row: layout.y,
                              w: layout.w,
                              h: layout.h,
                            }
                          ),
                        });
                      }
                    );
                  }}
                />
              </div>
            </Card>
          </Box>
        )}

        <Space h="xl" className="display-none-during-browser-print" />
      </Stack>
    </div>
  );
}

export default memo(DashboardTab);
