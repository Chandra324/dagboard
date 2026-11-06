// @vitest-environment jsdom
// The Table Creator's controls from mantine-react-table in the chosen language: its handles and
// its menus' buttons, which showed the table's English in every language.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { MantineEmotionProvider } from '@mantine/emotion';
import {
  addLanguage,
  chooseLocale,
  ENGLISH,
  PSEUDO_LOCALE,
  t,
} from '@microquant/model/core/i18n/locale';
import { pseudoLocalize } from '@microquant/model/core/i18n/pseudo';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomTableCreator } from './CustomTableCreator.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

// mantine-react-table's own English, which the creator showed in every language
const TABLE_ENGLISH = ['Move', 'Row Actions', 'Column Actions'];

let container: HTMLDivElement;
let root: Root;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));
});

beforeEach(async () => {
  // jsdom has no matchMedia, which Mantine reads for the color scheme and the breakpoints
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
  // The table draws the rows that fit its box, which jsdom's would leave none of
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 800, height: 600 })
  );
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  await chooseLocale(ENGLISH);
});

// The controls' names and tooltips, with the text shown
function shownText(): string {
  const names = [...container.querySelectorAll('[aria-label], [title]')].flatMap((element) =>
    ['aria-label', 'title'].map((name) => element.getAttribute(name) ?? '')
  );
  return [container.textContent ?? '', ...names].join('\n');
}

describe('the Table Creator in another language', () => {
  it('names its handles and its menus in it, with no English of the table', () => {
    act(() =>
      root.render(
        <MantineProvider>
          <MantineEmotionProvider>
            <CustomTableCreator
              columns={[
                { id: 'name', name: 'name', dataType: 'str' },
                { id: 'weight', name: 'weight', dataType: 'float' },
              ]}
              data={[{ name: 'AAPL', weight: 0.5 }]}
              onDataChange={() => {}}
              onColumnsChange={() => {}}
            />
          </MantineEmotionProvider>
        </MantineProvider>
      )
    );
    const text = shownText();
    expect(text).toContain(t('Move'));
    expect(text).toContain(t('Row actions'));
    expect(text).toContain(t('Column actions'));
    for (const english of TABLE_ENGLISH) {
      expect(text).not.toContain(english);
    }
  });
});

describe('a wide Table Creator', () => {
  it('draws only the columns in view, as it draws only the rows in view', () => {
    const columns = Array.from({ length: 300 }, (_, i) => ({
      id: `c${i}`,
      name: `c${i}`,
      dataType: 'float' as const,
    }));
    const row = Object.fromEntries(columns.map(({ id }, i) => [id, i]));
    act(() =>
      root.render(
        <MantineProvider>
          <MantineEmotionProvider>
            <CustomTableCreator
              columns={columns}
              data={Array.from({ length: 50 }, () => row)}
              onDataChange={() => {}}
              onColumnsChange={() => {}}
              readOnly
            />
          </MantineEmotionProvider>
        </MantineProvider>
      )
    );
    // each header's name is in its input
    const headers = [...container.querySelectorAll<HTMLInputElement>('thead th input')].map(
      (input) => input.value
    );
    expect(headers[0]).toBe('c0');
    // the 800 px box holds a few columns, and a few more are drawn past it
    expect(headers.length).toBeGreaterThan(2);
    expect(headers.length).toBeLessThan(20);
    expect(container.querySelectorAll('tbody tr:first-child td').length).toBeLessThan(20);
  });
});
