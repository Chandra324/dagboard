// @vitest-environment jsdom
// The browser's bar in the scheme the app shows: the release build's two theme-color metas
// follow the system's scheme with the body's colour in each, and the manifest's colours are the
// light scheme's, with the dark scheme's in its user_preferences. Once the app shows a scheme, both
// metas take the body's colour in it, the scheme picked in Settings → Appearance too.
import { MantineProvider } from '@mantine/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_MARK } from '../src/brand-mark.ts';
import { followBodyColor, ThemeColor } from '../src/theme-color.tsx';
import { SCHEME_COLORS, THEME_COLOR_METAS, webManifest } from '../vite/web-manifest.ts';

// The body's colour in each scheme, as Mantine's baseline sets it from --mantine-color-body
const BODY_STYLE = `
  :root[data-mantine-color-scheme='light'] body { background-color: rgb(255, 255, 255); }
  :root[data-mantine-color-scheme='dark'] body { background-color: rgb(26, 35, 40); }
`;

/** The page's theme-color metas, as the release build writes them, and the body's colours. */
function releaseHead() {
  document.head.innerHTML = '';
  for (const attrs of THEME_COLOR_METAS) {
    const meta = document.createElement('meta');
    meta.name = attrs.name;
    meta.media = attrs.media;
    meta.content = attrs.content;
    document.head.append(meta);
  }
  const style = document.createElement('style');
  style.textContent = BODY_STYLE;
  document.head.append(style);
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;

/** Renders ThemeColor with Mantine showing `scheme`, and waits a frame. */
async function show(scheme: 'light' | 'dark') {
  root ??= createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      <MantineProvider forceColorScheme={scheme}>
        <ThemeColor />
      </MantineProvider>,
    ),
  );
  await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}

const contents = () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((meta) => meta.content);

// A system in the light scheme
beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener: () => {}, removeEventListener: () => {} }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  act(() => root?.unmount());
  root = undefined;
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-mantine-color-scheme');
});

describe("the release build's colours", () => {
  it("are the body's in each scheme, as index.html's first paint and the loader have them", () => {
    expect(SCHEME_COLORS).toEqual({ light: '#ffffff', dark: '#1a2328' });
    expect(SCHEME_COLORS).toEqual({ light: APP_MARK.colors.light.background, dark: APP_MARK.colors.dark.background });
  });

  it('give each scheme of the system its own theme-color meta', () => {
    expect(THEME_COLOR_METAS).toEqual([
      { name: 'theme-color', media: '(prefers-color-scheme: light)', content: '#ffffff' },
      { name: 'theme-color', media: '(prefers-color-scheme: dark)', content: '#1a2328' },
    ]);
  });

  it("give the manifest the light scheme's colours, and the dark scheme's as its user_preferences", () => {
    expect(webManifest('/')).toMatchObject({
      background_color: '#ffffff',
      theme_color: '#ffffff',
      user_preferences: { color_scheme: { dark: { background_color: '#1a2328', theme_color: '#1a2328' } } },
    });
  });
});

describe('ThemeColor', () => {
  it('sets both metas to the dark body, when the app shows the dark scheme over a light system', async () => {
    releaseHead();
    await show('dark');
    expect(document.documentElement.getAttribute('data-mantine-color-scheme')).toBe('dark');
    expect(contents()).toEqual(['rgb(26, 35, 40)', 'rgb(26, 35, 40)']);
  });

  it('sets both metas to the light body, and follows the scheme when it changes', async () => {
    releaseHead();
    await show('light');
    expect(contents()).toEqual(['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
    await show('dark');
    expect(contents()).toEqual(['rgb(26, 35, 40)', 'rgb(26, 35, 40)']);
  });

  it("leaves the metas as they are while the body has no colour, and a page with none, as the dev server's", async () => {
    releaseHead();
    followBodyColor();
    expect(contents()).toEqual(['#ffffff', '#1a2328']);
    document.head.innerHTML = '';
    await show('dark');
    expect(document.querySelector('meta[name="theme-color"]')).toBeNull();
  });
});
