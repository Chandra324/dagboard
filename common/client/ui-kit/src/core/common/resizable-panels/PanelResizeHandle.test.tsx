// @vitest-environment jsdom
// A pane's resize handle is a focusable separator, so it has a name that says what it resizes.
import { act, forwardRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { Panel, PanelGroup } from 'react-resizable-panels';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';

import PanelResizeHandle from './PanelResizeHandle.tsx';
import { ResizablePanelProvider } from './store/ResizablePanelProvider.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no matchMedia, which Mantine reads for the color scheme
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
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

test('names the separator after what it resizes', () => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <ResizablePanelProvider>
            <PanelGroup direction="vertical">
              <Panel id="top" order={1}>
                Top
              </Panel>
              <PanelResizeHandle
                label="Resize the console"
                orientation="horizontal"
                adjacentPanelIds={{ top: 'top', bottom: 'console' }}
              />
              <Panel id="console" order={2}>
                Console
              </Panel>
            </PanelGroup>
          </ResizablePanelProvider>
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );

  const separator = container.querySelector('[data-panel-resize-handle-id]');
  expect(separator?.getAttribute('aria-label')).toBe('Resize the console');
  expect(separator?.getAttribute('tabindex')).toBe('0');
});
