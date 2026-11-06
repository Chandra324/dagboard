// @vitest-environment jsdom
// A select's options show what each item is, its description, under its label, and its search
// finds an item by its description's words too, after those whose label has it.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import CustomSelect, { matching } from './CustomSelect.tsx';
import type { CustomComboboxItem } from './CustomMultiSelect.tsx';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
  // nor ResizeObserver, which a select's scroll area reads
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

const BRICKS: CustomComboboxItem[] = [
  { value: 'ta.sma', label: 'ta.simple_moving_avg', description: 'Simple moving average of the prices.\n\nArgs:\n    window: how many days' },
  { value: 'ta.ema', label: 'ta.exponential_moving_avg', description: 'Exponential moving average.' },
  { value: 'array.merge', label: 'array.merge_str_arrays', description: 'Merges two arrays of strings.' },
  { value: 'average', label: 'stats.average' },
];

/** Renders the select, opens it and types `search`, and resolves to its options' labels and descriptions. */
function typed(data: CustomComboboxItem[], search: string) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<MantineProvider><CustomSelect withoutPortal data={data} /></MantineProvider>));
  const input = container.querySelector('input')!;
  act(() => input.click());
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, search);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return [...container.querySelectorAll('[role="option"]')].map((option) => ({
    text: option.textContent,
    description: option.querySelector('[data-testid="custom-select-option-description"]')?.textContent,
  }));
}

describe('a select with descriptions', () => {
  it("shows each item's description's first paragraph under its label, and nothing for an item without one", () => {
    expect(typed(BRICKS, '')).toEqual([
      { text: 'ta.simple_moving_avg' + 'Simple moving average of the prices.', description: 'Simple moving average of the prices.' },
      { text: 'ta.exponential_moving_avgExponential moving average.', description: 'Exponential moving average.' },
      { text: 'array.merge_str_arraysMerges two arrays of strings.', description: 'Merges two arrays of strings.' },
      { text: 'stats.average', description: undefined },
    ]);
  });

  it('finds an item by words of its description that its label lacks', () => {
    expect(typed(BRICKS, 'moving average').map(({ description }) => description)).toEqual([
      'Simple moving average of the prices.',
      'Exponential moving average.',
    ]);
    // Each word, wherever it is in the description, and in any case
    expect(typed(BRICKS, 'Strings MERGES').map(({ text }) => text)).toEqual(['array.merge_str_arraysMerges two arrays of strings.']);
  });

  it('lists the items whose label has the search first', () => {
    expect(matching(BRICKS, 'average').map(({ value }) => value)).toEqual(['average', 'ta.sma', 'ta.ema']);
  });
});

describe('a select without descriptions', () => {
  const PLAIN: CustomComboboxItem[] = [
    { value: 'new', label: 'New Logic Brick' },
    { value: 'double', label: 'double', group: 'Logic Bricks' },
    { value: 'fx_ts', label: 'fx_ts', group: 'Link Bricks' },
  ];

  it('finds items by their label alone, in their order', () => {
    expect(matching(PLAIN, 'o').map(({ value }) => value)).toEqual(['new', 'double']);
    expect(matching(PLAIN, '').map(({ value }) => value)).toEqual(['new', 'double', 'fx_ts']);
    expect(matching(PLAIN, 'brick double')).toEqual([]);
  });

  it('keeps each group together, with its items found by their label first', () => {
    const grouped: CustomComboboxItem[] = [
      { value: 'a', label: 'rates', group: 'Logic Bricks', description: 'Daily FX.' },
      { value: 'b', label: 'fx_ts', group: 'Logic Bricks' },
      { value: 'c', label: 'fx_rates', group: 'Link Bricks' },
    ];
    expect(matching(grouped, 'fx').map(({ value }) => value)).toEqual(['b', 'a', 'c']);
  });
});

describe('a select that creates options', () => {
  /** Renders a creatable select, opens it and types `search`, and gives its options' text. */
  function creating(search: string, onChange = vi.fn(), onCreate = vi.fn()) {
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() =>
      root!.render(
        <MantineProvider>
          <CustomSelect
            withoutPortal
            creatable
            data={[{ value: 'MSFT', label: 'MSFT' }]}
            onChange={onChange}
            onCreate={onCreate}
          />
        </MantineProvider>
      )
    );
    const input = container.querySelector('input')!;
    act(() => input.click());
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, search);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const options = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
    return { texts: options.map((option) => option.textContent), options };
  }

  it('offers the option that the text has once trimmed, in any case, and not to create it', () => {
    expect(creating('MSFT ').texts).toEqual(['MSFT']);
    act(() => root?.unmount());
    expect(creating(' msft').texts).toEqual(['MSFT']);
  });

  it('creates the text without the spaces around it', () => {
    const onChange = vi.fn();
    const onCreate = vi.fn();
    const { texts, options } = creating('  NVDA ', onChange, onCreate);
    expect(texts).toEqual(['+ Create NVDA']);
    act(() => options[0]!.click());
    expect(onChange).toHaveBeenCalledWith('NVDA');
    expect(onCreate).toHaveBeenCalledWith('NVDA');
  });

  it('offers to create nothing for blank text', () => {
    expect(creating('   ').texts).toEqual(['MSFT']);
  });
});
