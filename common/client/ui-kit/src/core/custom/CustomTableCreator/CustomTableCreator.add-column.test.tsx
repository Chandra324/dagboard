// @vitest-environment jsdom
// Add Column names each column it makes so that no other column has its name or id, even once a
// column was deleted.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
  CustomTableCreator,
  newColumnName,
  type ColumnState,
  type TableDataState,
} from './CustomTableCreator.tsx';

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme and the breakpoints
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
  // nor ResizeObserver, which the table reads
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

const START: ColumnState[] = [
  { name: 'id', id: 'id', dataType: 'int', isIndex: true },
  { name: 'value', id: 'value', dataType: 'float' },
];

/** Renders the editor holding its own columns, as the Inputs panel does. */
function draw() {
  const state: { columns: ColumnState[]; remove?: (id: string) => void } = {
    columns: START,
  };
  function Editor() {
    const [columns, setColumns] = useState(START);
    const [data, setData] = useState<TableDataState[]>([{ id: 1, value: 2 }]);
    state.columns = columns;
    // what the column menu's Delete Column does
    state.remove = (id) =>
      setColumns((cols) => cols.filter((col) => col.id !== id));
    return (
      <CustomTableCreator
        variant="data-frame"
        columns={columns}
        data={data}
        onColumnsChange={setColumns}
        onDataChange={setData}
      />
    );
  }
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <Editor />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  const addColumn = () =>
    act(() =>
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Add Column"]')!
        .click()
    );
  return { state, addColumn };
}

describe('Add Column', () => {
  it('gives a unique name and id after a column is deleted', () => {
    const { state, addColumn } = draw();
    addColumn();
    addColumn();
    expect(state.columns.map((col) => col.name)).toEqual([
      'id',
      'value',
      'New Col 3',
      'New Col 4',
    ]);
    act(() => state.remove!('value'));
    addColumn();
    const names = state.columns.map((col) => col.name);
    const ids = state.columns.map((col) => col.id);
    expect(names).toEqual(['id', 'New Col 3', 'New Col 4', 'New Col 5']);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('skips a name or an id another column has', () => {
    expect(newColumnName([{ name: 'a', id: 'a' }])).toBe('New Col 2');
    expect(newColumnName([{ name: 'New Col 2', id: 'x' }])).toBe('New Col 3');
    expect(newColumnName([{ name: 'b', id: 'New Col 2' }])).toBe('New Col 3');
  });
});
