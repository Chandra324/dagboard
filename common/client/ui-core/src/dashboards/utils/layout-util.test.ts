// Where a widget moved into another panel goes in each layout size: where it was dropped in
// the size on screen, and in the others the first free place among its new panel's widgets,
// never its place in the panel it left
import type {
  Layout,
  ScreenLayout,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { describe, expect, test } from 'vitest';

import { movedWidgetLayouts } from './layout-util.ts';
import { commonLayout } from './layout-utils.ts';

const at = (col: number, row: number, w = 4, h = 4): Layout => ({
  col,
  row,
  w,
  h,
});

// One row of four 4 x 4 widgets in 16 columns, which wraps the fourth in 12 columns
const fourCharts: ScreenLayout[] = [0, 1, 2, 3].map((i) => ({
  ...commonLayout(at(0, i * 4)),
  sm: at(0, i * 4, 6),
  md: at(0, i * 4, 8),
  lg: i < 3 ? at(i * 4, 0) : at(0, 4),
  xl: at(i * 4, 0),
  report: at(i * 4, 0),
}));

// A one-row widget that was low in the panel it left, in every size
const intOutput: ScreenLayout = {
  ...commonLayout({ ...at(4, 4, 1, 1), minW: 1, minH: 1 }),
  xs: { ...at(0, 16, 1, 1), minW: 1, minH: 1 },
};

describe('a widget moved into another panel', () => {
  test('alone in a new panel, sits at its top left in the other sizes', () => {
    const moved = movedWidgetLayouts(intOutput, [], 'xl', at(2, 0, 1, 1));
    expect(moved.xl).toEqual({ ...at(2, 0, 1, 1), minW: 1, minH: 1 });
    (['xs', 'sm', 'md', 'lg', 'report'] as const).forEach((size) => {
      expect(moved[size]).toEqual({ ...at(0, 0, 1, 1), minW: 1, minH: 1 });
    });
  });

  test('takes the first free place among the panel’s widgets in each other size', () => {
    const moved = movedWidgetLayouts(intOutput, fourCharts, 'xl', at(0, 4, 1, 1));
    expect(moved.xl).toEqual({ ...at(0, 4, 1, 1), minW: 1, minH: 1 });
    // Right of the wrapped fourth chart in 12 columns
    expect(moved.lg).toEqual({ ...at(4, 4, 1, 1), minW: 1, minH: 1 });
    // Below the charts, which take the whole row, in one column
    expect(moved.xs).toEqual({ ...at(0, 16, 1, 1), minW: 1, minH: 1 });
    // Below the charts in 6 and 8 columns too, where each takes the whole width
    expect(moved.sm).toEqual({ ...at(0, 16, 1, 1), minW: 1, minH: 1 });
    expect(moved.md).toEqual({ ...at(0, 16, 1, 1), minW: 1, minH: 1 });
    expect(moved.report).toEqual({ ...at(0, 4, 1, 1), minW: 1, minH: 1 });
  });

  test('keeps its width and height in each size', () => {
    const chart: ScreenLayout = { ...commonLayout(at(8, 12, 6, 3)), lg: at(0, 9, 12, 5) };
    const moved = movedWidgetLayouts(chart, [], 'xl', at(1, 0, 6, 3));
    expect(moved.lg).toEqual(at(0, 0, 12, 5));
    expect(moved.md).toEqual(at(0, 0, 6, 3));
  });
});
