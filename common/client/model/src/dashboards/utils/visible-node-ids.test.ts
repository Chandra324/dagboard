import { describe, expect, test } from 'vitest';

import type { Dashboard, OutputPanel, Tab } from '../types/DashboardWrapper.ts';
import { visibleNodeIds } from './visible-node-ids.ts';

function panel(vizWidgetIds: number[], inputWidgetIds: number[] = []): OutputPanel {
  return { title: '', collapsible: false, vizWidgetIds, inputWidgetIds };
}

function tab(outputPanelIds: string[], inputWidgetIds: number[] = []): Tab {
  return { name: '', outputPanelIds, inputWidgetIds };
}

// Two tabs, each with panels of viz widgets, under the dagboard's input widgets 1 and 2. Node 9 is
// a subdagboard selector, and 50 a function node no widget shows.
const wrapper = {
  dashboard: {
    inputWidgetIds: [2, 1],
    tabIds: ['a', 'b'],
    settings: { subdagboardSelector: [{ id: 9 }] },
  } as unknown as Dashboard,
  tabsById: { a: tab(['p1', 'p2'], [3]), b: tab(['p3'], [4]) },
  outputPanelsById: {
    p1: panel([11, 12], [5]),
    p2: panel([13]),
    p3: panel([21, 12]),
  },
};

describe('visibleNodeIds', () => {
  test("the dagboard's inputs, the tab's inputs, its panels' widgets and the selectors", () => {
    expect(visibleNodeIds(wrapper, 'a')).toEqual([1, 2, 3, 5, 9, 11, 12, 13]);
    expect(visibleNodeIds(wrapper, 'b')).toEqual([1, 2, 4, 9, 12, 21]);
  });

  test('an unknown tab or panel adds nothing', () => {
    expect(visibleNodeIds(wrapper, 'gone')).toEqual([1, 2, 9]);
    const broken = { ...wrapper, tabsById: { a: tab(['p1', 'gone']) } };
    expect(visibleNodeIds(broken, 'a')).toEqual([1, 2, 5, 9, 11, 12]);
  });
});
