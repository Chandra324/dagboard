// @vitest-environment jsdom
// A subdagboard's split has a focusable handle, so it has a name that says what it resizes.
import { act, forwardRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';

import SubdagboardHorizontal from './SubdagboardHorizontal.tsx';
import SubdagboardVertical from './SubdagboardVertical.tsx';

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

test("names each split's handle after the parts it resizes", () => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <SubdagboardHorizontal left="Left" right="Right" rootDashboardId="d1" index={0} />
          <SubdagboardVertical top="Top" bottom="Bottom" rootDashboardId="d2" index={0} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );

  const names = [...container.querySelectorAll('[data-panel-resize-handle-id]')].map((separator) =>
    separator.getAttribute('aria-label')
  );
  expect(names).toEqual(['Resize the left and the right part', 'Resize the upper and the lower part']);
});
