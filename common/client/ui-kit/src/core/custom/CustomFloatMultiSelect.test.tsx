// @vitest-environment jsdom
// A list of floats takes negative numbers and exponents as typed, and Create adds only a number,
// never what parseFloat makes of other text.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import CustomFloatMultiSelect, { parseFloatText } from './CustomFloatMultiSelect.tsx';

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
  // nor ResizeObserver, which the dropdown's scroll area reads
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

/** Renders an empty list of floats and types `text`: resolves to the input, the options and onChange. */
function typed(text: string) {
  const onChange = vi.fn();
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <CustomFloatMultiSelect value={[]} onChange={onChange} creatable />
      </MantineProvider>
    )
  );
  const input = container.querySelector('input')!;
  act(() => input.focus());
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  return { input, options, onChange };
}

describe('CustomFloatMultiSelect', () => {
  it.each([
    ['-0.05', -0.05],
    ['1e-3', 0.001],
    ['-2', -2],
    ['+1.5E2', 150],
  ])('keeps %s as typed and creates %s', (text, expected) => {
    const { input, options, onChange } = typed(text);
    expect(input.value).toBe(text);
    const create = options.find((o) => o.textContent?.includes('Create'));
    expect(create?.textContent).toContain(text);
    act(() => create!.click());
    expect(onChange).toHaveBeenCalledWith([expected]);
  });

  it.each(['1.2.3', '1e', '-', '1-2'])('offers no Create for %s, which is no number', (text) => {
    const { input, options } = typed(text);
    expect(input.value).toBe(text);
    expect(options.some((o) => o.textContent?.includes('Create'))).toBe(false);
  });

  it('drops letters that no number holds', () => {
    expect(typed('1x2').input.value).toBe('12');
  });
});

describe('parseFloatText', () => {
  it('reads a whole number written out, and nothing else', () => {
    expect(parseFloatText(' -0.05 ')).toBe(-0.05);
    expect(parseFloatText('.5')).toBe(0.5);
    expect(parseFloatText('1.')).toBe(1);
    expect(parseFloatText('1e-13')).toBe(1e-13);
    expect(parseFloatText('1.2.3')).toBeUndefined();
    expect(parseFloatText('12abc')).toBeUndefined();
    expect(parseFloatText('')).toBeUndefined();
    expect(parseFloatText('1e999')).toBeUndefined();
  });
});
