import { t } from '@microquant/model/core/i18n/locale';
import type { InputWidgetNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import { castDraft } from 'immer';
import { v4 as uuid } from 'uuid';

import {
  bricksPlacedIn,
  dropNode,
  inputWidgetIdsAt,
  takeInputWidgetOut,
} from '../utils/dagboard-layout.ts';
import type { DagboardState } from '../utils/dagboard-state.ts';
import type { RunEngine, StoreAccess } from './slice-deps.ts';

/**
 * The actions on the dagboard's layout: its tabs and panels, where its widgets are placed in
 * them, and its settings
 */
export type LayoutSlice = Pick<
  DagboardState,
  | 'putInputWidgetBefore'
  | 'putInputWidgetOnEnd'
  | 'createNewTab'
  | 'deleteTab'
  | 'updateTab'
  | 'updatePanel'
  | 'createNewPanel'
  | 'deletePanel'
  | 'moveVizWidgetPanel'
  | 'updateDagboardSettings'
>;

export interface LayoutSliceDeps extends StoreAccess {
  engine: RunEngine;
}

/** The layout's actions. A tab or panel deleted takes its bricks with it, and their runs. */
export function createLayoutSlice({
  get,
  set,
  engine,
}: LayoutSliceDeps): LayoutSlice {
  return {
    putInputWidgetBefore: (widgetIdA, widgetIdB) => {
      set((state) => {
        const widgetB = state.nodesById[widgetIdB]! as InputWidgetNode;

        takeInputWidgetOut(state, widgetIdA);

        const widgetIds = inputWidgetIdsAt(state, widgetB.location);
        widgetIds.splice(widgetIds.indexOf(widgetIdB), 0, widgetIdA);
        state.nodesById[widgetIdA] = castDraft({
          ...state.nodesById[widgetIdA]!,
          location: widgetB.location,
        } as InputWidgetNode);
      });
    },
    putInputWidgetOnEnd: (widgetId, location) => {
      set((state) => {
        takeInputWidgetOut(state, widgetId);

        inputWidgetIdsAt(state, location).push(widgetId);
        state.nodesById[widgetId] = castDraft({
          ...state.nodesById[widgetId]!,
          location,
        } as InputWidgetNode);
      });
    },
    createNewTab: () => {
      const tabId = uuid();
      const outputPanelId = uuid();

      set((state) => {
        state.outputPanelsById[outputPanelId] = {
          vizWidgetIds: [],
          title: '',
          collapsible: false,
          inputWidgetIds: [],
        };
        // Named in the language chosen as it's made, with the first number no tab has
        const names = new Set(state.dashboard.tabIds.map((id) => state.tabsById[id]?.name));
        let number = state.dashboard.tabIds.length + 1;
        while (names.has(t('Tab {number}', { number }))) number++;
        state.tabsById[tabId] = {
          name: t('Tab {number}', { number }),
          outputPanelIds: [outputPanelId],
          inputWidgetIds: [],
        };
        state.dashboard.tabIds.push(tabId);
      });
      return tabId;
    },
    deleteTab: (tabId) => {
      const tab = get().tabsById[tabId];
      // Its panels' bricks and its own inputs go with it, as each would alone
      const removed = bricksPlacedIn(
        get(),
        tab?.outputPanelIds ?? [],
        tabId
      );
      set((state) => {
        removed.forEach((nodeId) => dropNode(state, nodeId));
        state.dashboard.tabIds = state.dashboard.tabIds.filter(
          (id) => id != tabId
        );
        for (const outputPanelId of tab?.outputPanelIds ?? []) {
          delete state.outputPanelsById[outputPanelId];
        }
        delete state.tabsById[tabId];
      });
      engine.forgetRuns(removed);
    },
    updateTab: (tabId, tab) => {
      set((state) => {
        state.tabsById[tabId] = { ...state.tabsById[tabId]!, ...tab };
      });
    },
    updatePanel: (panelId, panel) => {
      set((state) => {
        state.outputPanelsById[panelId] = {
          ...state.outputPanelsById[panelId]!,
          ...panel,
        };
      });
    },
    createNewPanel: (tabId) => {
      const outputPanelId = uuid();

      set((state) => {
        state.tabsById[tabId]?.outputPanelIds.push(outputPanelId);
        state.outputPanelsById[outputPanelId] = {
          vizWidgetIds: [],
          title: '',
          collapsible: true,
          inputWidgetIds: [],
        };
      });
      return outputPanelId;
    },
    deletePanel: (panelId) => {
      // Its bricks, inputs as well as charts, go with it, as each would alone
      const removed = bricksPlacedIn(get(), [panelId]);
      set((state) => {
        removed.forEach((nodeId) => dropNode(state, nodeId));
        Object.entries(state.tabsById).forEach(([_tabId, tab]) => {
          tab.outputPanelIds = tab.outputPanelIds.filter(
            (id) => id != panelId
          );
        });
        delete state.outputPanelsById[panelId];
      });
      engine.forgetRuns(removed);
    },
    moveVizWidgetPanel: (vizWidgetId, panelId) => {
      set((state) => {
        Object.entries(state.outputPanelsById).forEach(([id, panel]) => {
          const vizWidgetIdx = panel.vizWidgetIds.findIndex(
            (widgetId) => widgetId == vizWidgetId
          );
          if (vizWidgetIdx != -1) {
            panel.vizWidgetIds.splice(vizWidgetIdx, 1);
          }
          if (id == panelId) {
            panel.vizWidgetIds.push(vizWidgetId);
          }
        });
      });
    },
    updateDagboardSettings: (settings) => {
      set((state) => {
        state.dashboard.settings = settings;
      });
    },
  };
}
