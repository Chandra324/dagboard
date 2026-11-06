// What the node editor shows of the node it edits: its title, icon and label, its widget, and
// which tabs it has, with the settings each edits.
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { SettingInfo } from '@microquant/model/dashboards/types/Setting';
import { widgetKindOf } from '@microquant/model/dashboards/widgets/WidgetRegistry';
import { DAGBOARD_FUNCTION_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { removeOrgPrefix } from '../../../../functions/utils/fn-utils.ts';
import { UNKNOWN_WIDGET_ICON } from '../../../widgets/UnknownWidget.tsx';
import type {
  AppWidget,
  AppWidgetRegistry,
} from '../../../widgets/widgetRegistry.ts';
import { functionSettingsConfig } from './function-settings.ts';

/** The editor's tabs, in the order they show. */
export interface NodeTabs {
  inputs: boolean;
  outputs: boolean;
  settings: boolean;
  css: boolean;
  /** The tab it opens on: the inputs, else the outputs, else the settings. */
  first: 'inputs' | 'outputs' | 'settings';
}

export interface NodeView {
  /** A brick's name without its org, or a widget's type. */
  title: string;
  icon: string;
  /** A widget's label. A brick has none. */
  label: string | undefined;
  /** Whether it's a widget the app doesn't have, which offers no settings and can't change type. */
  isUnknownWidget: boolean;
  /** The app's widget for a widget node. */
  widget: AppWidget | undefined;
  /**
   * The settings the Settings tab shows: not the CSS, which has its own tab, nor a Logic Brick's
   * sub-dagboard unless the brick has a _target output.
   */
  tabSettings: NamedVariable[];
  /** The CSS setting's info, where the node has a CSS setting. */
  cssInfo: SettingInfo | undefined;
  tabs: NodeTabs;
}

/** What the editor shows of `node`, whose widget, if it's one, is in `widgets`. */
export function nodeView(node: NodeType, widgets: AppWidgetRegistry): NodeView {
  const isFunction = node.type == 'function';
  const isUnknownWidget = !isFunction && node.unknown == true;
  const widget =
    isFunction || isUnknownWidget
      ? undefined
      : widgets.get(widgetKindOf(node), node.subType);
  const widgetConfig = widget?.config;
  const settingsConfig = isFunction
    ? functionSettingsConfig()
    : widgetConfig?.settings || [];

  const outputs = node.outputs || [];
  const hasTargetOutput = outputs.some(({ name }) => name === '_target');
  const tabSettings = settingsConfig.filter(
    ({ name, type }) =>
      type !== 'css' &&
      !(isFunction && name === 'subDagboard' && !hasTargetOutput)
  );
  const cssInfo = settingsConfig.find((s) => s.type == 'css')?.info;

  const hasInputs = (node.inputs?.length || 0) > 0;
  const hasOutputs = outputs.length > 0;
  return {
    title: isFunction ? removeOrgPrefix(node.functionId) : node.subType,
    icon: isFunction
      ? DAGBOARD_FUNCTION_ICON
      : (widgetConfig?.icon ?? UNKNOWN_WIDGET_ICON),
    label: isFunction ? undefined : node.label,
    isUnknownWidget,
    widget,
    tabSettings,
    cssInfo,
    tabs: {
      inputs: hasInputs,
      outputs: hasOutputs,
      settings: tabSettings.length > 0,
      css: cssInfo != undefined,
      first: hasInputs ? 'inputs' : hasOutputs ? 'outputs' : 'settings',
    },
  };
}
