import type { DashboardWrapper } from '../types/DashboardWrapper.ts';

/**
 * The nodes a dagboard's view reads while `activeTabId` is the tab shown: the dagboard's input
 * widgets, the tab's input widgets, the viz and input widgets of the tab's panels, and the
 * subdagboard selectors, whose `_target` output picks the subdagboard. A widget shows its own
 * node's inputs, so these are what a compute must answer for the view; only the graph and
 * the node debugger read other nodes. In ascending order, each once.
 */
export function visibleNodeIds(
  wrapper: Pick<DashboardWrapper, 'dashboard' | 'tabsById' | 'outputPanelsById'>,
  activeTabId: string
): number[] {
  const ids = new Set<number>(wrapper.dashboard.inputWidgetIds);
  const tab = wrapper.tabsById[activeTabId];
  tab?.inputWidgetIds.forEach((id) => ids.add(id));
  tab?.outputPanelIds.forEach((panelId) => {
    const panel = wrapper.outputPanelsById[panelId];
    panel?.vizWidgetIds.forEach((id) => ids.add(id));
    panel?.inputWidgetIds.forEach((id) => ids.add(id));
  });
  wrapper.dashboard.settings.subdagboardSelector.forEach((selector) => {
    if (selector.id !== undefined) {
      ids.add(selector.id);
    }
  });
  return [...ids].sort((a, b) => a - b);
}
