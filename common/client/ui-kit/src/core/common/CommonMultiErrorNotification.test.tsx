// @vitest-environment jsdom
// A notification's list of errors: "Show N more errors" is a button, so a keyboard opens
// the other errors, and it says whether they show. A long brick name wraps inside it.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import CommonMultiErrorNotification from './CommonMultiErrorNotification.tsx';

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
  // The scroll area watches its size
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

test('opens the other errors from a button, which says whether they show', () => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <CommonMultiErrorNotification errors={['First', 'Second', 'Third']} />
      </MantineProvider>
    )
  );
  const toggle = container.querySelector('button')!;
  expect(toggle.textContent).toBe('Show 2 more errors');
  expect(toggle.getAttribute('type')).toBe('button');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');

  act(() => toggle.click());
  expect(toggle.textContent).toBe('Show less');
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});

test('wraps a long brick name at the notification\'s width, rather than widening its list', () => {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <MantineProvider>
        <CommonMultiErrorNotification errors={['Logic Brick "microquant/examples/feeds.mock.sector_returns" is missing']} />
      </MantineProvider>
    )
  );
  const list = container.querySelector('ul')!;
  expect(getComputedStyle(list).overflowWrap).toBe('anywhere');
  // The list's area is no wider than the notification
  expect([...container.querySelectorAll<HTMLElement>('*')].some((el) => el.style.maxWidth === '100%')).toBe(true);
});
