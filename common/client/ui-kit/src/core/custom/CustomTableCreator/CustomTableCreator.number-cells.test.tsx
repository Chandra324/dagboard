// @vitest-environment jsdom
// The Table Creator's number cells: what's typed or pasted is kept as a number, or as no value
// once the cell is emptied, never as another number or as the text of one being typed.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomTableCreator, type TableDataState } from './CustomTableCreator.tsx';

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

/** Draws a table with a float column `f` and an int column `i`, keeping the data it sends. */
function draw() {
  const sent: TableDataState[][] = [];
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <CustomTableCreator
            columns={[
              { id: 'f', name: 'f', dataType: 'float' },
              { id: 'i', name: 'i', dataType: 'int' },
            ]}
            data={[{ f: 0.5, i: 3 }]}
            onDataChange={(data) => sent.push(data.map((row) => ({ ...row })))}
            onColumnsChange={() => {}}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return sent;
}

/** Puts `text` in the cell that shows `shown`, as typing or a paste ends there. */
function enter(shown: string, text: string) {
  const cell = [...container.querySelectorAll<HTMLInputElement>('tbody input')].find(
    (input) => input.value === shown
  )!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    cell.focus();
    setValue.call(cell, text);
    cell.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('a float cell', () => {
  it.each([
    ['1e-5', 0.00001],
    ['0.0000000001', 1e-10],
  ])('keeps %s as %s', (text, num) => {
    const sent = draw();
    enter('0.5', text);
    expect(sent).toEqual([[{ f: num, i: 3 }]]);
  });

  it('keeps no value once emptied, rather than an empty text the brick gets as 0', () => {
    const sent = draw();
    enter('0.5', '');
    expect(sent).toEqual([[{ f: null, i: 3 }]]);
  });

  it('keeps nothing of a number being typed, such as -', () => {
    const sent = draw();
    enter('0.5', '-');
    expect(sent).toEqual([]);
  });
});

describe('an int cell', () => {
  it('keeps no value once emptied, and nothing of a number being typed', () => {
    const sent = draw();
    enter('3', '-');
    expect(sent).toEqual([]);
    enter('-', '');
    expect(sent).toEqual([[{ f: 0.5, i: null }]]);
  });
});

describe('a float cell holding NaN or an infinity', () => {
  // A float column holds them as numbers, or as the text protobuf JSON writes
  const special = ['NaN', 'Infinity', '-Infinity', Number.NaN, -Infinity];

  /** The value and the placeholder of each float cell of a table of `values` */
  function cells(values: unknown[], readOnly: boolean, sent: TableDataState[][] = []) {
    act(() =>
      root.render(
        <MantineProvider>
          <MantineEmotionProvider>
            <CustomTableCreator
              readOnly={readOnly}
              columns={[
                { id: 'f', name: 'f', dataType: 'float' },
                { id: 'i', name: 'i', dataType: 'int' },
              ]}
              data={values.map((f, i) => ({ f: f as number, i }))}
              onDataChange={(data) => sent.push(data.map((row) => ({ ...row })))}
              onColumnsChange={() => {}}
            />
          </MantineEmotionProvider>
        </MantineProvider>
      )
    );
    return [...container.querySelectorAll<HTMLInputElement>('tbody tr')].map((row) => {
      const input = row.querySelector<HTMLInputElement>('input')!;
      return [input.value, input.placeholder];
    });
  }

  it.each([true, false])('shows it as the table widgets do, read-only %s', (readOnly) => {
    expect(cells(special, readOnly)).toEqual([
      ['', 'NaN'],
      ['', 'Infinity'],
      ['', '-Infinity'],
      ['', 'NaN'],
      ['', '-Infinity'],
    ]);
  });

  it('keeps it while another cell is edited', () => {
    const sent: TableDataState[][] = [];
    cells(['NaN', 0.5], false, sent);
    enter('0.5', '2');
    expect(sent).toEqual([
      [
        { f: 'NaN', i: 0 },
        { f: 2, i: 1 },
      ],
    ]);
  });

  it('shows a missing cell and a number as before', () => {
    expect(cells([null, 0.5], true)).toEqual([
      ['', ''],
      ['0.5', ''],
    ]);
  });
});
