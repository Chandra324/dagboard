import { FN_SETTING_REFRESH_NAME } from '@microquant/model/core/utils/constants';
import type {
  FunctionNode,
  VizWidgetNode,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createWidgetRegistry } from '@microquant/model/dashboards/widgets/WidgetRegistry';
import { DAGBOARD_FUNCTION_ICON } from '@microquant/ui-kit/core/utils/constants.ts';
import { lazy } from 'react';
import { describe, expect, it } from 'vitest';

import { removeOrgPrefix } from '../../../../functions/utils/fn-utils.ts';
import { UNKNOWN_WIDGET_ICON } from '../../../widgets/UnknownWidget.tsx';
import type { AppWidget } from '../../../widgets/widgetRegistry.ts';
import { nodeView } from './node-view.ts';

const scalar = (name: string, extra: Partial<NamedVariable> = {}) =>
  ({ name, type: 'int', container: 'scalar', ...extra }) as NamedVariable;

const CSS_INFO = { description: 'Its own style' };

// A chart with a title setting and a CSS setting
const CHART: AppWidget = {
  config: {
    kind: 'visualization',
    subType: 'Chart',
    icon: 'tabler:chart-line',
    inputs: [],
    outputs: [],
    settings: [
      scalar('title', { type: 'str' }),
      scalar('CSS', { type: 'css', info: CSS_INFO }),
    ],
  },
  Component: lazy(async () => ({ default: () => null })),
} as unknown as AppWidget;

const widgets = createWidgetRegistry([CHART]);

const chartNode = (extra: Partial<VizWidgetNode> = {}) =>
  ({
    type: 'vizWidget',
    subType: 'Chart',
    label: 'Prices',
    inputs: [],
    outputs: [],
    settings: [],
    ...extra,
  }) as VizWidgetNode;

describe('nodeView', () => {
  it("shows a brick by its name and the Logic Brick's icon, with its refresh setting, opening on its inputs", () => {
    const node: FunctionNode = {
      type: 'function',
      functionId: '_private/prices',
      inputs: [scalar('n')],
      outputs: [scalar('out')],
      settings: [],
    };
    const view = nodeView(node, widgets);
    expect(view.title).toBe(removeOrgPrefix('_private/prices'));
    expect(view.icon).toBe(DAGBOARD_FUNCTION_ICON);
    expect(view.label).toBeUndefined();
    expect(view.widget).toBeUndefined();
    expect(view.tabSettings.map(({ name }) => name)).toEqual([
      FN_SETTING_REFRESH_NAME,
    ]);
    expect(view.tabs).toEqual({
      inputs: true,
      outputs: true,
      settings: true,
      css: false,
      first: 'inputs',
    });
  });

  it('shows a widget by its type and label, with its CSS in a tab of its own, opening on its outputs', () => {
    const view = nodeView(chartNode({ outputs: [scalar('x')] }), widgets);
    expect(view.title).toBe('Chart');
    expect(view.icon).toBe('tabler:chart-line');
    expect(view.label).toBe('Prices');
    expect(view.widget).toBe(CHART);
    expect(view.tabSettings.map(({ name }) => name)).toEqual(['title']);
    expect(view.cssInfo).toEqual(CSS_INFO);
    expect(view.tabs).toEqual({
      inputs: false,
      outputs: true,
      settings: true,
      css: true,
      first: 'outputs',
    });
  });

  it("shows a widget the app doesn't have with no widget, settings or CSS", () => {
    const view = nodeView(
      chartNode({ subType: 'Gone', unknown: true }),
      widgets
    );
    expect(view.isUnknownWidget).toBe(true);
    expect(view.widget).toBeUndefined();
    expect(view.icon).toBe(UNKNOWN_WIDGET_ICON);
    expect(view.tabs).toEqual({
      inputs: false,
      outputs: false,
      settings: false,
      css: false,
      first: 'settings',
    });
  });
});
