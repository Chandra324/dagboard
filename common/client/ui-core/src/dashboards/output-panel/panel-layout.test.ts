import type {
  Layout,
  ScreenLayout,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { describe, expect, test } from 'vitest';

import {
  gridLayouts,
  pageBreakPositions,
  reportPanelHeight,
  widgetLayoutChanges,
} from './panel-layout.ts';

const place = (col: number, row: number, w = 4, h = 2): Layout => ({
  col,
  row,
  w,
  h,
  minW: 2,
  minH: 1,
});

const everywhere = (layout: Layout): ScreenLayout => ({
  xs: layout,
  sm: layout,
  md: layout,
  lg: layout,
  xl: layout,
  report: layout,
});

const item = (id: number, x: number, y: number, w = 4, h = 2) => ({
  gridId: 'panel',
  id: `${id}`,
  x,
  y,
  w,
  h,
});

describe('gridLayouts', () => {
  test("gives a widget's place in each size as the grid's x and y", () => {
    const layouts = { ...everywhere(place(0, 0)), md: place(2, 3, 6, 4) };
    const grid = gridLayouts(layouts);
    expect(grid.md).toEqual({ x: 2, y: 3, w: 6, h: 4 });
    expect(grid.report).toEqual({ x: 0, y: 0, w: 4, h: 2 });
    expect(Object.keys(grid)).toEqual(['xs', 'sm', 'md', 'lg', 'xl', 'report']);
  });
});

describe('widgetLayoutChanges', () => {
  const layouts: Record<number, ScreenLayout> = {
    1: everywhere(place(0, 0)),
    2: everywhere(place(4, 0)),
    3: everywhere(place(0, 0)),
  };
  const layoutsOf = (id: number) => layouts[id]!;

  test('changes nothing for widgets that stayed where they were', () => {
    expect(
      widgetLayoutChanges('md', [item(1, 0, 0), item(2, 4, 0)], [1, 2], layoutsOf)
    ).toEqual([]);
  });

  test("changes a moved widget's place in that size only, keeping its minimum size", () => {
    expect(
      widgetLayoutChanges('md', [item(1, 0, 0), item(2, 0, 2, 6)], [1, 2], layoutsOf)
    ).toEqual([
      {
        nodeId: 2,
        movedIn: false,
        layouts: { ...layouts[2], md: place(0, 2, 6) },
      },
    ]);
  });

  test("moves a widget dropped from another panel in, where it was dropped in that size", () => {
    const [change] = widgetLayoutChanges(
      'md',
      [item(1, 0, 0), item(3, 4, 0)],
      [1],
      layoutsOf
    );
    expect(change).toMatchObject({ nodeId: 3, movedIn: true });
    expect(change!.layouts.md).toEqual(place(4, 0));
  });
});

describe("a report panel's pages", () => {
  test('take whole pages, one at least, letting the content run a little past the last', () => {
    expect(reportPanelHeight(10, 1000)).toBe(1000);
    expect(reportPanelHeight(1102, 1000)).toBe(1000);
    expect(reportPanelHeight(1103, 1000)).toBe(2000);
    expect(reportPanelHeight(2103, 1000)).toBe(3000);
  });

  test('break wherever the content runs past a page', () => {
    expect(pageBreakPositions(900, 1000)).toEqual([]);
    expect(pageBreakPositions(1000, 1000)).toEqual([]);
    expect(pageBreakPositions(2500, 1000)).toEqual([1000, 2000]);
  });
});
