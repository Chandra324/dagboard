// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SelectInputWidgetProps } from './config.ts';
import SelectInputWidget from './widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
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
  // the select's scroll area measures itself, which jsdom has no observer for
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
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

type Outputs = SelectInputWidgetProps['outputs'];

/** Draws the Single Select with these Selections, keeping the outputs it sends. */
function draw(selections: string[], value: string | null = null) {
  const sent: Outputs[] = [];
  act(() =>
    root.render(
      <MantineProvider>
        <SelectInputWidget
          label="Ticker"
          disabled={false}
          required={false}
          settings={{ 'Allow Creation of New Selections': true, CSS: '' }}
          inputs={{ Selections: selections }}
          outputs={{ '': value }}
          onWidgetUpdate={(outputs) => sent.push(outputs)}
        />
      </MantineProvider>
    )
  );
  return sent;
}

/** Opens the select, types `text` in it, and gives its options' text. */
function typed(text: string): string[] {
  const input = container.querySelector('input')!;
  act(() => input.click());
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return [...document.querySelectorAll('[role="option"]')].map(
    (option) => option.textContent ?? ''
  );
}

describe('the Single Select', () => {
  it('lists a repeated selection once', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    draw(['AAPL', 'AAPL', 'MSFT']);
    expect(typed('')).toEqual(['AAPL', 'MSFT']);
    expect(
      error.mock.calls.some((call) => String(call[0]).includes('same key'))
    ).toBe(false);
  });

  it('offers the selection that text typed with spaces has, not to create it', () => {
    draw(['AAPL', 'MSFT']);
    expect(typed('MSFT ')).toEqual(['MSFT']);
  });

  it('creates a selection without the spaces around it', () => {
    const sent = draw(['AAPL', 'MSFT']);
    const options = typed(' NVDA ');
    expect(options).toEqual(['+ Create NVDA']);
    const create = [...document.querySelectorAll('[role="option"]')][0]!;
    act(() => (create as HTMLElement).click());
    expect(sent.at(-1)).toEqual({ '': 'NVDA' });
  });
});
