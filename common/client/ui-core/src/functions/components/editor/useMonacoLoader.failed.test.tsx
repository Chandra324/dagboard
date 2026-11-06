// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and Monaco's loader read.
//
// Monaco's loader holds one configuration per page, so this file opens the editors with an
// edition's Monaco that fails to load, as when its chunk doesn't download.
import { act, type ReactNode } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendProvider } from '../../../core/backend/BackendProvider.tsx';
import { fakeBackend } from '../../../core/backend/fake-backend.ts';
import { ShellSlotsProvider, type ShellSlots } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { CssEditor } from '../../../dashboards/edit-mode/node/CssEditor.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const loadMonaco = vi.fn(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
const SLOTS: ShellSlots = { loadMonaco };

let root: Root;
let container: HTMLDivElement;

async function render(children: ReactNode) {
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <BackendProvider backend={fakeBackend()}>
            <ShellSlotsProvider slots={SLOTS}>{children}</ShellSlotsProvider>
          </BackendProvider>
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  for (let i = 0; i < 3; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  }
}

beforeEach(() => {
  // Mantine reads the preferred color scheme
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
});

describe("the editors when the edition's Monaco fails to load", () => {
  it("say the brick's code editor didn't load and offer a reload, rather than loading forever", async () => {
    const { default: MonacoEditor } = await import('./MonacoEditor.tsx');
    await render(<MonacoEditor code="a = 1" functionId="acme.shared/python/a" />);

    expect(container.textContent).toContain("The code editor didn't load");
    expect([...container.querySelectorAll('button')].map((button) => button.textContent)).toContain('Reload');
    expect(console.error).toHaveBeenCalledWith('Monaco initialization: error:', expect.any(TypeError));
  });

  it("say so in a node's CSS editor too, and try the load again when an editor mounts next", async () => {
    loadMonaco.mockClear();
    await render(<CssEditor label="CSS" language="css" value="" onChange={vi.fn()} />);

    expect(container.textContent).toContain("The code editor didn't load");
    expect(loadMonaco).toHaveBeenCalledTimes(1);
  });
});
