// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TextVizWidgetProps } from './config.ts';
import TextOutputWidget from './widget.tsx';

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
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// Draws the widget with this value, and gives the text it shows
function draw(value: unknown): string {
  act(() =>
    root.render(
      <MantineProvider>
        <TextOutputWidget
          label=""
          disabled={false}
          required={false}
          settings={{ CSS: '' } as TextVizWidgetProps['settings']}
          inputs={{ '': value as string }}
          outputs={{}}
          onWidgetUpdate={() => {}}
        />
      </MantineProvider>
    )
  );
  return container.querySelector('p')!.textContent!;
}

describe('TextOutputWidget', () => {
  it('is blank when the value is missing', () => {
    expect(draw(null)).toBe('');
    expect(draw(undefined)).toBe('');
  });

  it('shows the empty string as nothing, and other values as text', () => {
    expect(draw('')).toBe('');
    expect(draw('ready')).toBe('ready');
    expect(draw(42)).toBe('42');
    expect(draw(false)).toBe('false');
  });

  it('shows the text in its own direction, as Arabic or Hebrew need', () => {
    expect(draw('المبيعات ارتفعت.')).toBe('المبيعات ارتفعت.');
    expect(container.querySelector('p')!.getAttribute('dir')).toBe('auto');
  });
});
