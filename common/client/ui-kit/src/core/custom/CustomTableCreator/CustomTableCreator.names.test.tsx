// @vitest-environment jsdom
// The Table Creator's fields, which show no label of their own, have names a screen reader reads:
// a column's name field says which column it is, and a cell its column and its row.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { CustomTableCreator } from './CustomTableCreator.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  // jsdom has no matchMedia, which Mantine reads for the color scheme and the breakpoints
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  // The table draws the rows that fit its box, which jsdom's would leave none of
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 800, height: 600 })
  );
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const names = (selector: string) =>
  [...container.querySelectorAll<HTMLInputElement>(selector)].map((input) =>
    input.getAttribute('aria-label')
  );

it('names each column name field by its place, and each cell by its column and row', () => {
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <CustomTableCreator
            columns={[
              { id: 'symbol', name: 'symbol', dataType: 'str' },
              { id: 'shares', name: 'shares', dataType: 'int' },
              { id: 'held', name: 'held', dataType: 'bool' },
            ]}
            data={[
              { symbol: 'AAPL', shares: 10, held: true },
              { symbol: 'MSFT', shares: 5, held: false },
            ]}
            onDataChange={() => {}}
            onColumnsChange={() => {}}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );

  expect(names('thead input')).toEqual([
    'Name of column 1',
    'Name of column 2',
    'Name of column 3',
  ]);
  expect(names('tbody input')).toEqual([
    'symbol, row 1',
    'shares, row 1',
    'held, row 1',
    'symbol, row 2',
    'shares, row 2',
    'held, row 2',
  ]);
});
