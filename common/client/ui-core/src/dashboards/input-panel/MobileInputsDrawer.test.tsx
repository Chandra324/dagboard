// @vitest-environment jsdom
// A phone's inputs drawer, which a phone turned sideways takes off the page for the inputs' panel.
import { act, forwardRef } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { beforeAll, expect, test, vi } from 'vitest';

import useOverlayStore from '../../core/hooks/useOverlayStore.ts';
import MobileInputsDrawer from './MobileInputsDrawer.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));
// A dagboard with no inputs, and no Refresh to run it
vi.mock('../providers/DagboardProvider/DagboardProvider.tsx', () => {
  const state = {
    nodesById: {},
    dashboard: { inputWidgetIds: [] },
    hiddenNodeIds: [],
  };
  return {
    useDagboardContext: (select: (s: typeof state) => unknown) => select(state),
  };
});
vi.mock('./RefreshDagboardButton.tsx', () => ({
  RefreshDagboardButton: () => null,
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

test("closes as it leaves the page open, so it doesn't open again by itself when it's back", () => {
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const render = (shown: boolean) =>
    act(() =>
      root.render(
        <MantineEmotionProvider>
          <MantineProvider stylesTransform={emotionTransform}>
            {shown && <MobileInputsDrawer />}
          </MantineProvider>
        </MantineEmotionProvider>
      )
    );
  render(true);
  expect(useOverlayStore.getState().inputsDrawers).toBe(1);
  act(() =>
    useOverlayStore
      .getState()
      .setActiveOverlay({ type: 'mobileMenu', showInputs: true })
  );
  // The phone turns sideways, where the inputs are in their panel, and back
  render(false);
  expect(useOverlayStore.getState().inputsDrawers).toBe(0);
  expect(useOverlayStore.getState().activeOverlay).toBeNull();
  render(true);
  expect(useOverlayStore.getState().activeOverlay).toBeNull();

  // Another overlay, open as the drawer goes, stays open
  const other = { type: 'mobileMenu' as const, showInputs: false };
  act(() => useOverlayStore.getState().setActiveOverlay(other));
  render(false);
  expect(useOverlayStore.getState().activeOverlay).toEqual(other);
  act(() => root.unmount());
});
