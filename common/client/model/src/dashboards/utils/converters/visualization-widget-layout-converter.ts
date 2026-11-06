import type { VisualizationWidget_LayoutJson } from '@microquant/contracts/shared/dagboard';

import type { Layout } from '../../types/DashboardWrapper.ts';

export function toVisualizationWidgetLayout(
  layout: Layout
): VisualizationWidget_LayoutJson {
  return {
    column: layout.col,
    row: layout.row,
    height: layout.h,
    width: layout.w,
    minimumHeight: layout.minH,
    minimumWidth: layout.minW,
  };
}

export function fromVisualizationWidgetLayout(
  pbLayout?: VisualizationWidget_LayoutJson
): Layout {
  return {
    col: pbLayout?.column || 0,
    row: pbLayout?.row || 0,
    h: pbLayout?.height || 1,
    w: pbLayout?.width || 1,
    minH: pbLayout?.minimumHeight,
    minW: pbLayout?.minimumWidth,
  };
}
