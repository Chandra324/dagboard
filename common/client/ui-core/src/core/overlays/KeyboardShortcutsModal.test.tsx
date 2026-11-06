// @vitest-environment jsdom
// The Keyboard shortcuts page lists the key that lets Tab leave the code editor, which is
// Monaco's own and named nowhere else.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { tabFocusKey } from '../../functions/components/editor/tabFocusKey.ts';
import KeyboardShortcutsModal from './KeyboardShortcutsModal.tsx';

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

describe('Keyboard shortcuts', () => {
  it("has a row for the key that lets Tab leave the brick's code editor", () => {
    const container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() =>
      root!.render(
        <MantineProvider>
          <KeyboardShortcutsModal />
        </MantineProvider>
      )
    );

    const rows = [...container.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent)
    );
    expect(rows).toContainEqual([
      'Bricks',
      'Ctrl + M',
      'Tab leaves the code editor',
      'Makes Tab move the focus out of the code editor, rather than indent, until you press it again.',
    ]);
  });

  it("names Monaco's key for the platform: Ctrl + Shift + M on a Mac, where ⌘ + M minimizes", () => {
    expect(tabFocusKey('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Ctrl + M');
    expect(tabFocusKey('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Ctrl + M');
    expect(tabFocusKey('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)')).toBe('Ctrl + Shift + M');
    expect(tabFocusKey('Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)')).toBe('Ctrl + Shift + M');
  });
});
