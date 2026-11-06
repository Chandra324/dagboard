// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act, Suspense, type ReactNode } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';

import { lazyPart } from './lazy-part.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// A chunk that doesn't download, as import() rejects for one
const failed = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));

let root: Root;
let container: HTMLDivElement;

async function render(children: ReactNode) {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <p>The rest of the page</p>
          <Suspense fallback={null}>{children}</Suspense>
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  for (let i = 0; i < 3; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

const buttons = () => [...document.querySelectorAll('button')].map((button) => button.textContent);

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
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('a lazy part', () => {
  it('shows the part once its code loads, with its props', async () => {
    const Part = lazyPart(async () => ({ default: ({ name }: { name: string }) => <span>Hello {name}</span> }));
    await render(<Part name="Ada" />);
    expect(container.textContent).toContain('Hello Ada');
  });

  it("says in its place that it didn't load, and offers a reload, rather than taking the page down", async () => {
    const Part = lazyPart(failed);
    await render(<Part />);
    expect(container.textContent).toContain('The rest of the page');
    expect(container.textContent).toContain("This part of the app didn't load");
    expect(buttons()).toContain('Reload');
    expect(console.error).toHaveBeenCalledWith("A part of the app didn't load:", expect.any(TypeError));
  });

  it('shows nothing for a part that waits to be opened', async () => {
    const Part = lazyPart(failed, { fallback: 'none' });
    await render(<Part />);
    expect(container.textContent).toContain('The rest of the page');
    expect(container.textContent).not.toContain("didn't load");
    expect(buttons()).toEqual([]);
  });

  it('says so in a dialog of its own for a dialog, open while the dialog is, and closed as the dialog is', async () => {
    const useDialog = create<{ opened: boolean }>(() => ({ opened: true }));
    const Part = lazyPart(failed, {
      fallback: { dialog: { useOpened: () => useDialog((state) => state.opened), close: () => useDialog.setState({ opened: false }) } },
    });
    await render(<Part />);
    const dialog = () => document.querySelector('[role="dialog"]');
    expect(dialog()?.textContent).toContain("This part of the app didn't load");
    expect(buttons()).toContain('Reload');

    act(() => useDialog.setState({ opened: false }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(dialog()).toBeNull();
    act(() => useDialog.setState({ opened: true }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(dialog()?.textContent).toContain("This part of the app didn't load");
  });
});
