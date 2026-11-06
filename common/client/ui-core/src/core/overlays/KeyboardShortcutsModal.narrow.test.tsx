// @vitest-environment jsdom
// On a phone the Keyboard shortcuts page lists each key, with its action, description and pages
// below it, since a table of four columns is wider than the screen in some languages.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { afterEach, describe, expect, it } from 'vitest';

import KeyboardShortcutsModal from './KeyboardShortcutsModal.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A screen as wide as `width`, in pixels, for the media queries' max-width in em. */
function screenOf(width: number) {
  window.matchMedia = (query: string) => {
    const max = /max-width: ([\d.]+)em/.exec(query);
    return {
      matches: max ? width <= Number(max[1]) * 16 : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList;
  };
}

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = '';
});

function render(): HTMLElement {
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
  return container;
}

describe('Keyboard shortcuts', () => {
  it('lists each key on a phone, with its action, description and pages', () => {
    screenOf(390);
    const container = render();

    expect(container.querySelector('table')).toBeNull();
    const save = [...container.querySelectorAll('li')].find((item) => item.textContent?.startsWith('⌘ + S'));
    expect([...save!.querySelectorAll('p')].map((line) => line.textContent)).toEqual([
      '⌘ + S · Save',
      "Saves a dagboard's changes while Edit is on, or the brick open in the editor.",
      'Pages: Dagboards, bricks',
    ]);
  });

  it('is a table on a wider screen', () => {
    screenOf(1024);
    const container = render();

    expect(container.querySelector('ul')).toBeNull();
    expect([...container.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual([
      'Page(s)',
      'Shortcut',
      'Action',
      'Description',
    ]);
  });
});
