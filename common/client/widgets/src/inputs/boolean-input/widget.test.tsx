// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SwitchInputWidgetProps } from './config.ts';
import SwitchInputWidget from './widget.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const LABEL = 'Robust (HC3) errors for OLS';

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
  vi.restoreAllMocks();
});

type Outputs = SwitchInputWidgetProps['outputs'];

/** Draws the Boolean Input as an input panel does, keeping the outputs it sends. */
function draw(checked: boolean) {
  const sent: Outputs[] = [];
  act(() =>
    root.render(
      <MantineProvider>
        <MantineEmotionProvider>
          <SwitchInputWidget
            label={LABEL}
            disabled={false}
            required={false}
            settings={{ CSS: '' }}
            inputs={{}}
            outputs={{ '': checked }}
            onWidgetUpdate={(outputs) => sent.push(outputs)}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  return sent;
}

const theSwitch = () =>
  container.querySelector<HTMLInputElement>('input[role="switch"]')!;

describe('the Boolean Input', () => {
  it('names its switch with its label', () => {
    draw(true);
    const labels = [...theSwitch().labels!].map((l) => l.textContent?.trim());
    expect(labels).toContain(LABEL);
    expect(theSwitch().checked).toBe(true);
  });

  it('toggles when its label is clicked', () => {
    const sent = draw(false);
    const label = [...container.querySelectorAll('label')].find(
      (l) => l.textContent?.trim() === LABEL
    )!;
    act(() => label.click());
    expect(sent).toEqual([{ '': true }]);
  });
});
