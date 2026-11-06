import { t } from '@microquant/model/core/i18n/locale';
import { memo, useEffect, useLayoutEffect, useState } from 'react';
import { ActionIcon, Menu, Space, Tabs, Text } from '@mantine/core';
import { createStyles } from '@mantine/emotion';
import { useHotkeys } from '@mantine/hooks';
import { modals, openContextModal } from '@mantine/modals';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { useSearch } from '@tanstack/react-router';

import { useIsLayoutMode } from '../edit-mode/useIsLayoutMode.ts';
import type { Size } from '../gridstack/gridsize-util.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { bricksPlacedIn } from '../providers/DagboardProvider/utils/dagboard-layout.ts';
import TabComponent from './TabComponent.tsx';
import { TabSettingsForm } from './TabSettingsForm.tsx';

const useStyles = createStyles(() => ({
  editOptions: {
    cursor: 'pointer !important',
    '& *': {
      cursor: 'pointer !important',
    },
  },
}));

// Where a tab's ⋯ and the + that adds a tab show, from the tab list's corner
type Spot = { left: number; top: number; width: number; height: number };

// The spots of the tab list's tabs and of the + after them, by the `data-spot` they carry. The
// buttons sit beside the tab list, not in it, since a tab list holds only tabs, so they're
// placed over their spots, which follow the tabs as they're renamed, added or wrap.
function useSpots(
  list: HTMLElement | null,
  row: HTMLElement | null,
  layout: string
) {
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  useLayoutEffect(() => {
    if (!list || !row) return;
    const measure = () => {
      const origin = row.getBoundingClientRect();
      const next: Record<string, Spot> = {};
      list.querySelectorAll<HTMLElement>('[data-spot]').forEach((element) => {
        const box = element.getBoundingClientRect();
        next[element.dataset.spot!] = {
          left: box.left - origin.left,
          top: box.top - origin.top,
          width: box.width,
          height: box.height,
        };
      });
      setSpots((previous) =>
        JSON.stringify(previous) === JSON.stringify(next) ? previous : next
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    list.querySelectorAll('[data-spot]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [list, row, layout]);
  return spots;
}

// The spot of the + that adds a tab, after the tabs
const ADD_SPOT = 'add-tab';

// Whether a key goes to the page itself, with the focus on no element of it
const focusOnNothing = (event: KeyboardEvent) =>
  event.target === document.body || event.target === document.documentElement;

function TabsComponent() {
  const { classes } = useStyles();
  const { layout } = useSearch({
    strict: false,
  }) as { layout: Size | undefined };
  const dashboardInPrintMode = layout === 'report';
  const tabIds = useDagboardContext((s) => s.dashboard.tabIds);
  const tabsById = useDagboardContext((s) => s.tabsById);
  const nodesById = useDagboardContext((s) => s.nodesById);
  const outputPanelsById = useDagboardContext((s) => s.outputPanelsById);
  const createNewTab = useDagboardContext((s) => s.createNewTab);
  const deleteTab = useDagboardContext((s) => s.deleteTab);
  const updateTab = useDagboardContext((s) => s.updateTab);
  const isRootDagboard = useDagboardContext((s) => s.isRootDagboard);
  const layoutMode = useIsLayoutMode();
  const isLayoutMode = isRootDagboard && layoutMode;
  const activeTabId = useDagboardContext((s) => s.activeTabId || tabIds[0]!);
  const setActiveTabId = useDagboardContext((s) => s.setActiveTabId);
  const setShowsEveryTab = useDagboardContext((s) => s.setShowsEveryTab);
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const spots = useSpots(
    list,
    row,
    `${isLayoutMode} ${tabIds.map((id) => tabsById[id]?.name).join('\u0000')}`
  );
  // A report shows every tab, so the dagboard's computes answer every tab's widgets
  useEffect(() => {
    setShowsEveryTab(dashboardInPrintMode);
  }, [dashboardInPrintMode, setShowsEveryTab]);
  const goToNextTab = () => {
    const activeTabIdx = tabIds.indexOf(activeTabId);
    const newTabIdx = (activeTabIdx + 1) % tabIds.length;
    setActiveTabId(tabIds[newTabIdx]!);
  };

  const openTabModal = (tabId: string) => {
    modals.open({
      title: t('Edit tab'),
      children: (
        <TabSettingsForm
          name={tabsById[tabId]!.name}
          onSave={(name) => {
            updateTab(tabId, { name });
            modals.closeAll();
          }}
        />
      ),
    });
  };

  const openDeletionModal = (tabId: string) => {
    // The bricks in it go with it, so it says how many
    const bricks = bricksPlacedIn(
      { nodesById, outputPanelsById, tabsById },
      tabsById[tabId]!.outputPanelIds,
      tabId
    ).length;
    openContextModal({
      modal: 'DeletionModal',
      title: t('Delete tab'),
      innerProps: {
        message:
          bricks > 0
            ? t('{count, plural, one {This will delete the "{tab}" tab and the brick in it.} other {This will delete the "{tab}" tab and the # bricks in it.}}', { count: bricks, tab: tabsById[tabId]!.name })
            : t('This will delete the "{tab}" tab.', { tab: tabsById[tabId]!.name }),
        subtitle: t("This can't be undone"),
        confirmButtonText: t('Delete'),
        confirmInputText: tabsById[tabId]!.name,
        // The tab whose ⋯ it came from, which may not be the one shown
        onDelete: () => {
          deleteTab(tabId);
          if (activeTabId == tabId) {
            goToNextTab();
          }
        },
      },
    });
  };

  // Tab goes to the next tab of a dagboard that has more than one only while the focus is on
  // nothing, the page itself. Anywhere else, on a field, a button or a link, as the toolbar's icons,
  // in a code editor, which types it, or on the graph, its boxes or a resize handle,
  // Tab moves the focus on as the browser does, so it never traps it. A report shows every tab
  // and has no tab list, so there Tab always moves the focus, and the tab shown after it stays.
  const nextTabKey = (event: KeyboardEvent) => {
    if (!focusOnNothing(event)) return;
    event.preventDefault();
    goToNextTab();
  };
  useHotkeys(
    tabIds.length > 1 && !dashboardInPrintMode
      ? [['tab', nextTabKey, { preventDefault: false }]]
      : [],
    []
  );

  return dashboardInPrintMode ? (
    tabIds.map((tabId, i) => {
      return <TabComponent tabId={tabId} tabIndex={i} key={tabId} />;
    })
  ) : (
    <Tabs value={activeTabId}>
      {isLayoutMode || tabIds.length > 1 ? (
        // The tab list holds only the tabs, so the arrow keys move between them and nothing else,
        // and the buttons beside them, each tab's ⋯ and the + that adds a tab, sit over their spots
        //
        <div
          ref={setRow}
          className="display-none-during-browser-print"
          style={{ position: 'relative' }}
        >
          <Tabs.List ref={setList}>
            {tabIds.map((tabId) => (
              <Tabs.Tab
                key={tabId}
                value={tabId}
                data-spot={tabId}
                onClick={() => {
                  setActiveTabId(tabId);
                }}
                style={{ paddingRight: isLayoutMode ? '34px' : undefined }}
              >
                <Text>{tabsById[tabId]!.name}</Text>
              </Tabs.Tab>
            ))}
            {isLayoutMode && (
              <div
                data-spot={ADD_SPOT}
                aria-hidden
                style={{ width: '42px' }}
              />
            )}
          </Tabs.List>
          {isLayoutMode &&
            tabIds.map((tabId, i) => {
              const tabName = tabsById[tabId]!.name;
              const spot = spots[tabId];
              return (
                // The tab's ⋯, a menu of its actions, at the tab's right
                <Menu key={tabId} shadow="md" width={200}>
                  <Menu.Target>
                    <ActionIcon
                      data-tour={`tab-${i}-options-button`}
                      className={classes.editOptions}
                      style={{
                        position: 'absolute',
                        top: `${(spot?.top ?? 0) + 10}px`,
                        left: `${(spot?.left ?? 0) + (spot?.width ?? 0)}px`,
                        transform: 'translateX(-100%)',
                        zIndex: 200,
                      }}
                      aria-label={t('Actions for {name}', { name: tabName })}
                    >
                      <CustomIcon icon="tabler:dots-vertical" size="sm" />
                    </ActionIcon>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Label>{t('Tab options')}</Menu.Label>
                    <Menu.Item
                      data-tour={`tab-${i}-options-edit-tab`}
                      leftSection={<CustomIcon icon="tabler:edit" size="sm" />}
                      onClick={() => openTabModal(tabId)}
                    >
                      {t('Edit tab…')}
                    </Menu.Item>
                    {tabIds.length > 1 && (
                      <Menu.Item
                        data-tour={`tab-${i}-options-delete-tab`}
                        color="red"
                        // The theme's red text, which passes AA, where the item's own is red.6
                        c="var(--mantine-color-red-text)"
                        leftSection={
                          <CustomIcon icon="tabler:trash" size="sm" />
                        }
                        onClick={() => openDeletionModal(tabId)}
                      >
                        {t('Delete tab…')}
                      </Menu.Item>
                    )}
                  </Menu.Dropdown>
                </Menu>
              );
            })}
          {isLayoutMode && (
            // A button, not a tab, so an arrow key never adds a tab, centred in its spot
            <div
              style={{
                position: 'absolute',
                ...spots[ADD_SPOT],
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ActionIcon
                data-tour="tab-new-tab"
                variant="subtle"
                color="gray"
                aria-label={t('Add a tab')}
                onClick={() => {
                  const newTabId = createNewTab();
                  setActiveTabId(newTabId);
                }}
              >
                <CustomIcon icon="tabler:plus" size="sm" />
              </ActionIcon>
            </div>
          )}
        </div>
      ) : (
        <Space h="md" />
      )}
      {tabIds.map((tabId, i) => {
        return (
          <Tabs.Panel key={tabId} value={tabId}>
            {activeTabId == tabId && (
              <TabComponent tabId={tabId} tabIndex={i} />
            )}
          </Tabs.Panel>
        );
      })}
    </Tabs>
  );
}

export default memo(TabsComponent);
