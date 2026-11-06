// @vitest-environment jsdom
// The grid's wrapper, which sets how tall a panel is: it follows the grid's rows as the layout's
// size changes with the window's width, where the widgets wrap to more rows or to fewer, and
// keeps its height while a widget drags, so the panels below stay under the pointer
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { GRID_MOVING_CLASS } from './drag-helper.ts';
import type { Size } from './gridsize-util.ts';
import { ReactGridstack } from './ReactGridstack.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  document.documentElement.classList.remove(GRID_MOVING_CLASS);
  act(() => root.unmount());
  host.remove();
});

// Four widgets 4 columns wide and 4 rows high: one row of them in 16 columns, two in 12
const box = (x: number, y: number) => ({ x, y, w: 4, h: 4 });
const items = [0, 1, 2, 3].map((i) => {
  const layout = { ...box(i * 4, 0) };
  const lg = i < 3 ? box(i * 4, 0) : box(0, 4);
  return {
    id: `${i + 1}`,
    gridId: 'panel',
    layout: { xs: lg, sm: lg, md: lg, lg, xl: layout, report: layout },
    children: <span>{i + 1}</span>,
  };
});

function render(size: Size) {
  root.render(
    <ReactGridstack
      id="panel"
      items={items}
      forcedSize={size}
      disableDrag
      disableResize
      updateNodes={() => {}}
    />
  );
}

const wrapperHeight = () =>
  (host.querySelector('.grid-stack-wrapper') as HTMLElement).style.height;

// 4 rows of 94 px
const ROWS_4 = '376px';
const ROWS_8 = '752px';

describe('the height of a panel’s grid', () => {
  test('is its rows’ in the layout it opens with', async () => {
    await act(async () => render('xl'));
    expect(wrapperHeight()).toBe(ROWS_4);
  });

  test('follows the rows as the layout narrows and widens again', async () => {
    await act(async () => render('xl'));
    await act(async () => render('lg'));
    expect(wrapperHeight()).toBe(ROWS_8);
    await act(async () => render('xl'));
    expect(wrapperHeight()).toBe(ROWS_4);
  });

  test('stays as it was while a widget drags, and takes the rows once it is dropped', async () => {
    await act(async () => render('xl'));
    document.documentElement.classList.add(GRID_MOVING_CLASS);
    await act(async () => render('lg'));
    expect(wrapperHeight()).toBe(ROWS_4);
    await act(async () => {
      document.documentElement.classList.remove(GRID_MOVING_CLASS);
    });
    expect(wrapperHeight()).toBe(ROWS_8);
  });
});
