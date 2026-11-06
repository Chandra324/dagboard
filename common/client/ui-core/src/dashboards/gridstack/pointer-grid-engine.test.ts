import {
  GridStackEngine,
  type GridStackMode,
  type GridStackNode,
} from 'gridstack';
import { describe, expect, test } from 'vitest';

import { PointerGridEngine } from './pointer-grid-engine.ts';

// A cell's size and margin in pixels, as the grid has them
const [CELL_WIDTH, CELL_HEIGHT, MARGIN] = [100, 94, 5];

// What the grid calls on its engine as it drags a widget, which gridstack keeps internal
type DraggedNode = GridStackNode & { _moving?: boolean };
type Engine = GridStackEngine & {
  cleanNodes(): Engine;
  cacheRects(
    w: number,
    h: number,
    top: number,
    right: number,
    bottom: number,
    left: number
  ): Engine;
};

// Premier League 2023-24's widgets in 12 columns: the table across the top, then two widgets of
// 6 by 5, then one of 7 by 6 beside one of 5 by 6
function premierLeague(
  engineClass: typeof GridStackEngine,
  mode: GridStackMode = 'float'
) {
  const engine = new engineClass({ column: 12, mode }) as Engine;
  const add = (x: number, y: number, w: number, h: number) =>
    engine.addNode({ x, y, w, h }) as DraggedNode;
  const table = add(0, 0, 12, 9);
  const points = add(0, 9, 6, 5);
  const goals = add(6, 9, 6, 5);
  const matches = add(0, 14, 7, 6);
  const form = add(7, 14, 5, 6);
  return { engine, table, points, goals, matches, form };
}

// The widget dragged by whole cells, through each of `steps` from where it started, and dropped,
// as the grid moves it from its pixels
function drag(engine: Engine, node: DraggedNode, ...steps: [number, number][]) {
  engine.cleanNodes().beginUpdate(node);
  node._moving = true;
  engine.cacheRects(CELL_WIDTH, CELL_HEIGHT, MARGIN, MARGIN, MARGIN, MARGIN);
  const [x0, y0] = [node.x!, node.y!];
  steps.forEach(([dx, dy]) => {
    const [x, y] = [x0 + dx, y0 + dy];
    engine.moveNodeCheck(node, {
      x,
      y,
      cellWidth: CELL_WIDTH,
      cellHeight: CELL_HEIGHT,
      rect: {
        x: x * CELL_WIDTH + MARGIN,
        y: y * CELL_HEIGHT + MARGIN,
        w: node.w! * CELL_WIDTH - 2 * MARGIN,
        h: node.h! * CELL_HEIGHT - 2 * MARGIN,
      },
    });
  });
  delete node._moving;
  engine.endUpdate();
}

const at = ({ x, y }: GridStackNode) => ({ x, y });

describe('PointerGridEngine', () => {
  test("gridstack's own engine keeps a widget where it was until it covers over half of a bigger one", () => {
    const { engine, matches, form } = premierLeague(GridStackEngine);
    drag(engine, matches, [1, 0]);
    expect(at(matches)).toEqual({ x: 0, y: 14 });
    expect(at(form)).toEqual({ x: 7, y: 14 });
  });

  test("gridstack's gravity pulls a widget dragged down into empty rows back up", () => {
    const { engine, matches } = premierLeague(PointerGridEngine, 'top');
    drag(engine, matches, [0, 1]);
    expect(at(matches)).toEqual({ x: 0, y: 14 });
  });

  test('a widget dragged one cell right, beside a widget of another size, moves one cell, and pushes that one below it', () => {
    const { engine, matches, form } = premierLeague(PointerGridEngine);
    drag(engine, matches, [1, 0]);
    expect(at(matches)).toEqual({ x: 1, y: 14 });
    expect(at(form)).toEqual({ x: 7, y: 20 });
  });

  test('a widget dragged one cell left, beside a widget of another size, moves one cell, and what it pushed goes back as it leaves', () => {
    const { engine, matches, form } = premierLeague(PointerGridEngine);
    drag(engine, form, [-1, 0]);
    expect(at(form)).toEqual({ x: 6, y: 14 });
    expect(at(matches)).toEqual({ x: 0, y: 20 });
    drag(engine, form, [1, 0]);
    expect(at(form)).toEqual({ x: 7, y: 14 });
    // where the drag found it
    expect(at(matches)).toEqual({ x: 0, y: 20 });

    const fresh = premierLeague(PointerGridEngine);
    drag(fresh.engine, fresh.form, [-1, 0], [0, 0]);
    expect(at(fresh.form)).toEqual({ x: 7, y: 14 });
    expect(at(fresh.matches)).toEqual({ x: 0, y: 14 });
  });

  test('a widget dragged one cell up, into two widgets of another size, moves one cell, and pushes them below it', () => {
    const { engine, points, goals, matches, form } =
      premierLeague(PointerGridEngine);
    drag(engine, matches, [0, -1]);
    expect(at(matches)).toEqual({ x: 0, y: 13 });
    expect(at(points)).toEqual({ x: 0, y: 19 });
    expect(at(goals)).toEqual({ x: 6, y: 19 });
    expect(form.y).toBeGreaterThanOrEqual(24);
  });

  test('a widget dragged one cell down, into a widget below or into empty rows, moves one cell, and nothing moves up', () => {
    const { engine, table, points, goals, matches, form } =
      premierLeague(PointerGridEngine);
    drag(engine, points, [0, 1]);
    expect(at(points)).toEqual({ x: 0, y: 10 });
    expect(at(matches)).toEqual({ x: 0, y: 15 });
    drag(engine, matches, [0, 1]);
    expect(at(matches)).toEqual({ x: 0, y: 16 });
    expect(at(table)).toEqual({ x: 0, y: 0 });
    expect(at(goals)).toEqual({ x: 6, y: 9 });
    expect(at(form)).toEqual({ x: 7, y: 14 });
  });
});
