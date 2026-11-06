// @vitest-environment jsdom
// The pending screen: the edition's branded loader, which takes over the page's splash
// before it paints, at once and where its loop is, or the bars in an edition without a mark, on the
// appearance's background for the scheme the page shows.
import { act, useLayoutEffect } from 'react';
import { MantineProvider } from '@mantine/core';
import {
  brandSplashHtml,
  LOOP_MS,
  SPLASH_ID,
  type BrandMark,
} from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ShellSlotsProvider,
  type ShellSlots,
} from '../../layouts/main-layout/ShellSlots.tsx';
import { CommonLoadingScreen } from './CommonLoadingScreen.tsx';

// The screen's background reads the appearance, in the scheme the page shows
vi.mock('../../appearance/AppearanceProvider.tsx', () => ({
  useAppearanceStore: <T,>(select: (store: { state: object }) => T) =>
    select({
      state: {
        primaryColor: 'teal',
        darkBgColor: '#161E22',
        whiteColor: '#ffffff',
      },
    }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const MARK: BrandMark = {
  name: 'Bricks',
  width: 120,
  height: 56,
  strokeWidth: 5,
  paths: [{ d: 'M4 30H60' }, { d: 'M70 30H116', accent: true }],
  colors: {
    light: {
      background: '#ffffff',
      ink: '#111111',
      accent: '#008080',
      run: '#ff8800',
      idle: '#cccccc',
    },
    dark: {
      background: '#000000',
      ink: '#eeeeee',
      accent: '#00cccc',
      run: '#ffaa44',
      idle: '#333333',
    },
  },
};

let container: HTMLDivElement;
let root: Root;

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
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

/** Adds the page's splash, as index.html has it, `at` ms into its animations. */
function splash(at: number) {
  document.body.insertAdjacentHTML('afterbegin', brandSplashHtml(MARK));
  document.getElementById(SPLASH_ID)!.getAnimations = () =>
    [{ currentTime: at }] as unknown as Animation[];
}

/**
 * Renders the screen, and returns what the page showed when it painted: the last layout effect of
 * the render, a sibling's after the screen's, runs just before the paint.
 */
function render(slots: ShellSlots, forced?: 'light' | 'dark') {
  const painted: { splash: boolean; loader: boolean }[] = [];
  const Paint = () => {
    useLayoutEffect(() => {
      painted.push({
        splash: document.getElementById(SPLASH_ID) !== null,
        loader: container.querySelector('.mq-brand-loader') !== null,
      });
    }, []);
    return null;
  };
  act(() =>
    root.render(
      <MantineProvider forceColorScheme={forced}>
        <ShellSlotsProvider slots={slots}>
          <CommonLoadingScreen />
          <Paint />
        </ShellSlotsProvider>
      </MantineProvider>
    )
  );
  return painted;
}

const box = () => container.querySelector<HTMLElement>('.mq-brand-box');

describe('CommonLoadingScreen', () => {
  it('takes over the splash at once, where its loop is, so the page has one loader', () => {
    splash(2 * LOOP_MS + 400);
    const painted = render({ loaderMark: MARK });
    expect(painted).toEqual([{ splash: false, loader: true }]);
    expect(box()!.className).toBe('mq-brand-box');
    expect(box()!.style.getPropertyValue('--mq-brand-phase')).toBe('-400ms');
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toBe(
      'Loading Bricks'
    );
  });

  it('shows the loader after its appear delay, from the start of its loop, once the splash has gone', () => {
    render({ loaderMark: MARK });
    expect(box()!.className).toBe('mq-brand-box mq-brand-delayed');
    expect(box()!.style.getPropertyValue('--mq-brand-phase')).toBe('0ms');
  });

  it("paints the appearance's background for the scheme the page shows, such as a forced dark one", () => {
    const screen = () =>
      container.querySelector<HTMLElement>('div[style*="position: absolute"]')!;
    render({}, 'dark');
    expect(screen().style.backgroundColor).toBe('rgb(22, 30, 34)');
    render({}, 'light');
    expect(screen().style.backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it("draws the bars in an edition without a mark, as studio's, and leaves the page alone", () => {
    splash(0);
    render({});
    expect(box()).toBeNull();
    expect(container.querySelector('svg')!.getAttribute('fill')).toBe('teal');
    expect(document.getElementById(SPLASH_ID)).not.toBeNull();
  });
});
