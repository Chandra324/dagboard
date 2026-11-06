// @vitest-environment jsdom
// Typing on the Dagboards page goes into its search, every character a name can hold.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDashboardsPageKeybindings } from './useDashboardsPageKeybindings.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let term = '';

function Page() {
  const [searchTerm, setSearchTerm] = useState('');
  term = searchTerm;
  useDashboardsPageKeybindings([], searchTerm, setSearchTerm);
  return <button type="button">Tag</button>;
}

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  term = '';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<Page />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function press(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });
}

function type(text: string) {
  for (const ch of text) press(ch);
}

describe('useDashboardsPageKeybindings', () => {
  it.each(['Premier League 2023-24', "R's glm", 'Café', 'Ж', 'a_b.c', '日本'])(
    'puts %s in the search as typed',
    (text) => {
      type(text);
      expect(term).toBe(text);
    }
  );

  it('leaves shortcuts, named keys and composing keys out', () => {
    press('a', { ctrlKey: true });
    press('a', { metaKey: true });
    press('a', { altKey: true });
    press('Tab');
    press('F1');
    press('Shift');
    press('a', { isComposing: true });
    expect(term).toBe('');
  });

  it('keeps Backspace and Escape', () => {
    type('A-B');
    press('Backspace');
    expect(term).toBe('A-');
    press('Escape');
    expect(term).toBe('');
  });

  it('leaves Space to a focused button', () => {
    type('A');
    act(() => container.querySelector('button')!.focus());
    press(' ');
    expect(term).toBe('A');
  });
});
