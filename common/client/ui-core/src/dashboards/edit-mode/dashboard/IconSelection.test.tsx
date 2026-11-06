// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act, forwardRef } from 'react';
import { DEFAULT_THEME, MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ShellSlotsProvider,
  type ShellSlots,
} from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { IconSelection } from './IconSelection.tsx';

// Iconify's Icon fetches the icons it draws. The stand-in shows the icon's name.
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon({ icon }: { icon: string }, _ref) {
    return <i data-icon={icon} />;
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The picker's styles read the appearance's primary palette
const THEME = { colors: { customPrimary: DEFAULT_THEME.colors.blue } };

let container: HTMLDivElement;
let root: Root;
let fetched: string[];

function renderPicker(
  slots: ShellSlots,
  defaultSearch?: string,
  { activeIcon, onSelect = vi.fn() }: { activeIcon?: string; onSelect?: (icon: string) => void } = {}
) {
  act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <MantineProvider theme={THEME} stylesTransform={emotionTransform}>
          <MantineEmotionProvider>
            <ShellSlotsProvider slots={slots}>
              <IconSelection
                defaultSearch={defaultSearch}
                activeIcon={activeIcon}
                onSelect={onSelect}
              />
            </ShellSlotsProvider>
          </MantineEmotionProvider>
        </MantineProvider>
      </QueryClientProvider>
    )
  );
}

/** Lets the time pass, and the searches it starts finish. */
async function wait(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
  // React renders after the act, and starts the searches that the time made due
  await act(() => vi.advanceTimersByTimeAsync(0));
}

/** Types into the search box as the user would, so React sees the change. */
function type(text: string) {
  const input = container.querySelector('input')!;
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** The icons that the picker shows. */
function shown(): (string | null)[] {
  return [...container.querySelectorAll('[data-icon]')].map((icon) =>
    icon.getAttribute('data-icon')
  );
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
  // The scroll area watches its size
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
  // Iconify's search answers with one icon for each request
  fetched = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      fetched.push(url);
      const { searchParams } = new URL(url);
      const prefix = searchParams.get('prefix') ?? 'mdi';
      return {
        ok: true,
        json: async () => ({
          icons: [`${prefix}:${searchParams.get('query')}`],
        }),
      };
    })
  );
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the dagboard icon picker', () => {
  it("searches Iconify's API for each term when the edition has no search", async () => {
    renderPicker({}, 'tabler:chart-line');
    await wait(0);

    expect(fetched).toEqual([
      'https://api.iconify.design/search?query=chart&prefix=tabler',
      'https://api.iconify.design/search?query=line',
    ]);
    expect(shown()).toEqual(['tabler:chart', 'mdi:line']);
  });

  it("asks the edition's search with the debounced query, and shows what it finds", async () => {
    const searchIcons = vi.fn(async (query: string) => [
      `tabler:${query.replaceAll(' ', '-')}`,
    ]);
    renderPicker({ searchIcons });
    await wait(0);

    expect(searchIcons.mock.calls).toEqual([['dashboard']]);
    expect(shown()).toEqual(['tabler:dashboard']);

    type('chart');
    await wait(200);
    type('chart bar');
    await wait(500);

    expect(searchIcons.mock.calls).toEqual([['dashboard'], ['chart bar']]);
    expect(shown()).toEqual(['tabler:chart-bar']);
    expect(fetched).toEqual([]);
  });

  it('makes each icon a button named by it, which says the one chosen, and names its search box', async () => {
    const onSelect = vi.fn();
    const searchIcons = async () => ['tabler:chart-line', 'mdi:chart-bar'];
    renderPicker({ searchIcons }, undefined, {
      activeIcon: 'mdi:chart-bar',
      onSelect,
    });
    await wait(0);

    expect(container.querySelector('input')!.getAttribute('aria-label')).toBe(
      'Search icons'
    );
    const icons = [
      ...container.querySelectorAll<HTMLButtonElement>('button[aria-label]'),
    ];
    expect(
      icons.map((icon) => [
        icon.getAttribute('aria-label'),
        icon.getAttribute('aria-pressed'),
      ])
    ).toEqual([
      ['tabler:chart-line', 'false'],
      ['mdi:chart-bar', 'true'],
    ]);
    expect(icons[0]!.getAttribute('type')).toBe('button');
    // The chosen one in the primary button's colors
    const css = [...document.querySelectorAll('style')]
      .map((style) => style.textContent)
      .join('');
    expect(css).toMatch(
      /\.active\{background-color:var\(--mantine-primary-color-filled\);color:var\(--mantine-primary-color-contrast\);\}/
    );
    act(() => icons[0]!.click());
    expect(onSelect).toHaveBeenCalledWith('tabler:chart-line');
  });
});
