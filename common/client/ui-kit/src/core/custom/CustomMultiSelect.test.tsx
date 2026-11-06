// @vitest-environment jsdom
// A paste of several lines or cells, such as a column copied from a spreadsheet, adds one value
// each, where the single-line field would otherwise join them into one.
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CustomMultiSelect } from './CustomMultiSelect.tsx';
import CustomFloatMultiSelect from './CustomFloatMultiSelect.tsx';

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

function render(node: ReactNode): HTMLInputElement {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<MantineProvider>{node}</MantineProvider>));
  return container.querySelector('input')!;
}

/** Pastes `text` in `input`: resolves to whether the paste was left to the field. */
function paste(input: HTMLInputElement, text: string): boolean {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
  let kept = true;
  act(() => {
    kept = input.dispatchEvent(event);
  });
  return kept;
}

describe('CustomMultiSelect paste', () => {
  it('creates one value for each line, without repeats or empty lines', () => {
    const onChange = vi.fn();
    const input = render(<CustomMultiSelect value={['MSFT']} onChange={onChange} creatable />);
    expect(paste(input, 'AAPL\r\nMSFT\n\n GOOG \nAAPL\n')).toBe(false);
    expect(onChange).toHaveBeenCalledWith(['MSFT', 'AAPL', 'GOOG']);
  });

  it("picks the options a column names, by label and whatever the case, and leaves out others where it doesn't create", () => {
    const onChange = vi.fn();
    const input = render(
      <CustomMultiSelect
        value={[]}
        onChange={onChange}
        data={['USD', { label: 'Pound sterling', value: 'GBP' }]}
      />
    );
    paste(input, 'usd\tpound sterling\tXYZ');
    expect(onChange).toHaveBeenCalledWith(['USD', 'GBP']);
  });

  it('keeps repeats where non-unique selections are allowed', () => {
    const onChange = vi.fn();
    const input = render(
      <CustomMultiSelect value={[]} onChange={onChange} creatable allowNonUnique />
    );
    paste(input, 'a\na');
    expect(onChange).toHaveBeenCalledWith(['a', 'a']);
  });

  it('leaves a paste of one line, commas and all, to the field', () => {
    const onChange = vi.fn();
    const input = render(<CustomMultiSelect value={[]} onChange={onChange} creatable />);
    expect(paste(input, 'Smith, John')).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('adds each number of a pasted column to a list of numbers, never their digits as one', () => {
    const onChange = vi.fn();
    const input = render(<CustomFloatMultiSelect value={[]} onChange={onChange} creatable />);
    paste(input, '1\n2.5\n1e-3\nabc\n-4');
    expect(onChange).toHaveBeenCalledWith([1, 2.5, 0.001, -4]);
  });
});
