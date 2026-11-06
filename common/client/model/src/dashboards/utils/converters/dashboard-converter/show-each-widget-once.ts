import { isEqual } from 'lodash-es';

import type {
  Dashboard,
  InputWidgetNode,
  NodeType,
  OutputPanel,
  Tab,
} from '../../../types/DashboardWrapper.ts';

/**
 * Leaves each widget node in the one place it was read for: its first entry in the dagboard's input
 * panel, else in an output panel's, else in a tab's, else among the charts, as a node can be only
 * one widget. A dagboard written by hand or by a model can list a node in two entries, which would
 * otherwise show it twice, or, as an input widget among the charts, which have a layout, fail to
 * save. Entries that name no widget node, such as a function node's id, go too.
 */
export function showEachWidgetOnce(
  dashboard: Dashboard,
  tabsById: Record<string, Tab>,
  outputPanelsById: Record<string, OutputPanel>,
  nodesById: Record<number, NodeType>
) {
  const shown = new Set<number>();
  const once = (ids: number[], here: (node: NodeType) => boolean) =>
    ids.filter((id) => {
      const node = nodesById[id];
      if (node === undefined || shown.has(id) || !here(node)) return false;
      shown.add(id);
      return true;
    });
  const inputAt = (place: InputWidgetNode['location']) => (node: NodeType) =>
    node.type === 'inpWidget' && isEqual(node.location, place);
  dashboard.inputWidgetIds = once(
    dashboard.inputWidgetIds,
    inputAt({ level: 'dashboard' })
  );
  dashboard.tabIds.forEach((tabId) => {
    const tab = tabsById[tabId]!;
    tab.inputWidgetIds = once(
      tab.inputWidgetIds,
      inputAt({ level: 'tab', tabId })
    );
    tab.outputPanelIds.forEach((outputPanelId) => {
      const panel = outputPanelsById[outputPanelId]!;
      panel.inputWidgetIds = once(
        panel.inputWidgetIds,
        inputAt({ level: 'output-panel', outputPanelId })
      );
      panel.vizWidgetIds = once(
        panel.vizWidgetIds,
        (node) => node.type === 'vizWidget'
      );
    });
  });
}
