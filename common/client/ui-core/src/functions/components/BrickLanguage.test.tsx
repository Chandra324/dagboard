// @vitest-environment jsdom
// The brick's language in its code panel: a choice for a new brick where the catalogue has
// several languages, the language of a saved one, and nothing where it has one.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { BrickLanguage } from '../brick-language.ts';
import { BrickLanguageField } from './BrickLanguage.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const LANGUAGES: BrickLanguage[] = [
  { language: 'python', label: 'Python', runtime: '_root.lib/pyodide' },
  { language: 'r', label: 'R', runtime: '_root.lib/r' },
];

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  // Mantine reads the preferred color scheme, and the segmented control watches its size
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
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = (props: Parameters<typeof BrickLanguageField>[0]) =>
  act(() =>
    root.render(
      <MantineProvider>
        <BrickLanguageField {...props} />
      </MantineProvider>
    )
  );

describe("the brick's language", () => {
  it("offers a new brick each of the catalogue's languages, and picks the one clicked", () => {
    const onChange = vi.fn();
    render({ languages: LANGUAGES, language: 'python', onChange });
    const labels = [...container.querySelectorAll('label')].map(
      (label) => label.textContent
    );
    expect(labels).toEqual(['Python', 'R']);
    const r = container.querySelector<HTMLInputElement>('input[value="r"]')!;
    expect(
      container.querySelector<HTMLInputElement>('input[value="python"]')!
        .checked
    ).toBe(true);
    act(() => r.click());
    expect(onChange).toHaveBeenCalledWith('r');
  });

  it("names a saved brick's language", () => {
    render({ languages: LANGUAGES, language: 'r' });
    expect(
      container.querySelector('[data-testid="brick-language"]')!.textContent
    ).toBe('R');
    expect(container.querySelector('input')).toBeNull();
  });

  it('is nothing where the catalogue has one language, as studio has, or the language is unknown', () => {
    render({
      languages: LANGUAGES.slice(0, 1),
      language: 'python',
      onChange: vi.fn(),
    });
    expect(
      container.querySelector('[data-testid="brick-language"]')
    ).toBeNull();
    render({ languages: LANGUAGES, language: undefined, onChange: vi.fn() });
    expect(
      container.querySelector('[data-testid="brick-language"]')
    ).toBeNull();
  });
});
