// How a panel lays out its Viz Bricks: their places on the panel's grid, the changes a move on
// the grid makes to them, and, in a report, the panel's pages.
import type {
  Layout,
  ScreenLayout,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { isEqual } from 'lodash-es';

import type { Size } from '../gridstack/gridsize-util.ts';
import type { GridItemProps } from '../gridstack/ReactGridstack.tsx';
import { movedWidgetLayouts } from '../utils/layout-util.ts';

/** A widget's place on the grid in one size */
type GridLayout = { h: number; w: number; x: number; y: number };

const toGrid = ({ h, w, col, row }: Layout): GridLayout => ({ h, w, x: col, y: row });

/** A widget's places on the grid, in each size, from its layouts. */
export function gridLayouts(layouts: ScreenLayout): Record<Size, GridLayout> {
  return {
    xs: toGrid(layouts.xs),
    sm: toGrid(layouts.sm),
    md: toGrid(layouts.md),
    lg: toGrid(layouts.lg),
    xl: toGrid(layouts.xl),
    report: toGrid(layouts.report),
  };
}

/** A widget's new layouts after a change on a panel's grid, and whether it moved into the panel. */
export interface WidgetLayoutChange {
  nodeId: number;
  movedIn: boolean;
  layouts: ScreenLayout;
}

/**
 * The widgets' new layouts after the grid of a panel laid out `items` in `size`. A widget that was
 * already in the panel changes only where its place did. A widget dropped here from another panel
 * moves in, and in the other sizes gets a place among the panel's widgets. The grid knows no
 * minimum sizes, so each widget keeps its own.
 */
export function widgetLayoutChanges(
  size: Size,
  items: readonly GridItemProps[],
  panelWidgetIds: readonly number[],
  layoutsOf: (nodeId: number) => ScreenLayout
): WidgetLayoutChange[] {
  // the last item of each widget, in the order of their ids
  const itemsById = Object.fromEntries(items.map((item) => [item.id, item]));

  return Object.entries(itemsById).flatMap(([id, item]): WidgetLayoutChange[] => {
    const nodeId = parseInt(id);
    const layouts = layoutsOf(nodeId);
    const existing = layouts[size];
    const moved: Layout = {
      col: item.x,
      row: item.y,
      w: item.w,
      h: item.h,
      minH: existing.minH,
      minW: existing.minW,
    };

    if (!panelWidgetIds.includes(nodeId)) {
      const panelLayouts = panelWidgetIds.map((id) => layoutsOf(id));
      return [
        {
          nodeId,
          movedIn: true,
          layouts: movedWidgetLayouts(layouts, panelLayouts, size, moved),
        },
      ];
    }
    if (isEqual(existing, moved)) {
      return [];
    }
    return [{ nodeId, movedIn: false, layouts: { ...layouts, [size]: moved } }];
  });
}

// The content's height, in pixels, that may run past a report's last page before the panel
// takes another
const PAGE_OVERFLOW = 102;

/** A report panel's height: the whole pages, of `pageHeight` pixels, that its content takes. */
export function reportPanelHeight(contentHeight: number, pageHeight: number): number {
  const pages = Math.max(
    1,
    Math.ceil(Math.max(contentHeight - PAGE_OVERFLOW, 0) / pageHeight)
  );
  return pages * pageHeight;
}

/** Where a report panel's content crosses from one page, of `pageHeight` pixels, to the next. */
export function pageBreakPositions(contentHeight: number, pageHeight: number): number[] {
  const positions = [];
  for (let i = 1; i * pageHeight < contentHeight; i++) {
    positions.push(i * pageHeight);
  }
  return positions;
}
