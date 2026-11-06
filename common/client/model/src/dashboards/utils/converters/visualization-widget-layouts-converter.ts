import type { VisualizationWidget_LayoutJson } from '@microquant/contracts/shared/dagboard';
import { isEqual } from 'lodash-es';

import type { ScreenLayout } from '../../types/DashboardWrapper.ts';
import {
  fromVisualizationWidgetLayout,
  toVisualizationWidgetLayout,
} from './visualization-widget-layout-converter.ts';

const LAYOUT_MODES: [string, keyof ScreenLayout][] = [
  ['1', 'xs'],
  ['2', 'sm'],
  ['3', 'md'],
  ['4', 'lg'],
  ['5', 'xl'],
  ['6', 'report'],
];

/**
 * int32 is the LayoutMode in LayoutModes
 * 1 = xsmall
 * 2 = small
 * 3 = medium
 * 4 = large
 * 5 = xlarge
 * 6 = report
 * 7+ custom layout mode
 *
 * A widget that was loaded keeps its layouts as loaded, including those of custom layout modes, and only the layouts
 * that changed are written over them.
 */
export function toVisualizationWidgetLayouts(
  layout: ScreenLayout,
  loaded?: Record<string, VisualizationWidget_LayoutJson>
): Record<string, VisualizationWidget_LayoutJson> {
  const loadedLayout =
    loaded == undefined ? undefined : fromVisualizationWidgetLayouts(loaded);
  return LAYOUT_MODES.reduce(
    (m: Record<string, VisualizationWidget_LayoutJson>, [mode, key]) => {
      if (
        loadedLayout == undefined ||
        !isEqual(loadedLayout[key], layout[key])
      ) {
        m[mode] = toVisualizationWidgetLayout(layout[key]);
      }
      return m;
    },
    { ...loaded }
  );
}

/**
 * int32 is the LayoutMode in LayoutModes
 * 1 = xsmall
 * 2 = small
 * 3 = medium
 * 4 = large
 * 5 = xlarge
 * 6 = report
 * 7+ custom layout mode
 */
export function fromVisualizationWidgetLayouts(
  pbLayout: Record<string, VisualizationWidget_LayoutJson>
): ScreenLayout {
  return {
    xs: fromVisualizationWidgetLayout(pbLayout['1']!),
    sm: fromVisualizationWidgetLayout(pbLayout['2']!),
    md: fromVisualizationWidgetLayout(pbLayout['3']!),
    lg: fromVisualizationWidgetLayout(pbLayout['4']!),
    xl: fromVisualizationWidgetLayout(pbLayout['5']!),
    report: fromVisualizationWidgetLayout(pbLayout['6'] || pbLayout['5']!),
  };
}
