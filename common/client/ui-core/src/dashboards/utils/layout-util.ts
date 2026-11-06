import type {
  Layout,
  ScreenLayout,
} from '@microquant/model/dashboards/types/DashboardWrapper';

import {
  SCREEN_SIZES,
  type Size,
} from '../gridstack/gridsize-util.ts';

export function calculateWidgetLayouts(
  layouts: ScreenLayout[],
  newLayouts: ScreenLayout
): ScreenLayout {
  const layoutsByScreenSize = layouts.reduce(
    (
      m: {
        xs: Layout[];
        sm: Layout[];
        md: Layout[];
        lg: Layout[];
        xl: Layout[];
        report: Layout[];
      },
      layout
    ) => {
      m['xs'].push(layout.xs);
      m['sm'].push(layout.sm);
      m['md'].push(layout.md);
      m['lg'].push(layout.lg);
      m['xl'].push(layout.xl);
      m['report'].push(layout.report);

      return m;
    },
    { xs: [], sm: [], md: [], lg: [], xl: [], report: [] }
  );
  return {
    xs: calculateWidgetLayout(layoutsByScreenSize['xs']!, newLayouts.xs, 'xs'),
    sm: calculateWidgetLayout(layoutsByScreenSize['sm']!, newLayouts.sm, 'sm'),
    md: calculateWidgetLayout(layoutsByScreenSize['md']!, newLayouts.md, 'md'),
    lg: calculateWidgetLayout(layoutsByScreenSize['lg']!, newLayouts.lg, 'lg'),
    xl: calculateWidgetLayout(layoutsByScreenSize['xl']!, newLayouts.xl, 'xl'),
    report: calculateWidgetLayout(
      layoutsByScreenSize['report']!,
      newLayouts.report,
      'report'
    ),
  };
}

function calculateWidgetLayout(
  layouts: Layout[],
  newLayout: Layout,
  size: Size
): Layout {
  const { w: width, h: height } = newLayout;

  const maxWidth = SCREEN_SIZES[size].col;
  const rowMap: { [row: number]: number[] } = {};
  layouts.forEach(({ col: column, h: height, row, w: width }) => {
    for (let i = row!; i < row! + height!; i++) {
      if (rowMap[i] == undefined) {
        rowMap[i] = Array(maxWidth).fill(0);
      }
      for (let j = column!; j < column! + width!; j++) {
        rowMap[i]![j] = 1;
      }
    }
  });

  let rowCount = 0;
  while (true) {
    for (let i = 0; i < maxWidth; i++) {
      if (rowMap[rowCount] == undefined || rowMap[rowCount]![i] == 0) {
        if (doesRectangleFit(rowMap, rowCount, i, width!, height!)) {
          return { row: rowCount, col: i, w: width, h: height };
        }
      }
    }
    rowCount++;
  }
}

function doesRectangleFit(
  rowMap: { [row: number]: number[] },
  row: number,
  column: number,
  width: number,
  height: number
): boolean {
  for (let i = row; i < row + height; i++) {
    if (rowMap[i] == undefined) {
      continue;
    }
    for (let j = column; j < column + width; j++) {
      if (rowMap[i]![j] !== 0) {
        return false;
      }
    }
  }
  return true;
}

/**
 * The layouts of a widget moved into a panel whose other widgets have `others`: where it was
 * dropped in the size on screen, and in every other size the first free place in its new panel
 * that fits it there, as a new widget gets, rather than its place in the panel it left. It keeps
 * its minimum sizes.
 */
export function movedWidgetLayouts(
  moved: ScreenLayout,
  others: ScreenLayout[],
  size: Size,
  dropped: Pick<Layout, 'col' | 'row' | 'w' | 'h'>
): ScreenLayout {
  const placed = calculateWidgetLayouts(others, moved);
  const layouts = { ...moved };
  (Object.keys(layouts) as Size[]).forEach((key) => {
    layouts[key] = {
      ...moved[key],
      ...(key === size ? dropped : placed[key]),
    };
  });
  return layouts;
}
