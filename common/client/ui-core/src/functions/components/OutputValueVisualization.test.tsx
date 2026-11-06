// @vitest-environment jsdom
// The brick page's preview of an output: its Viz Brick draws on the surface a dagboard's
// widget card gives it, so that what the user picks there is what they'll see on a dagboard. And
// the picker of that Viz Brick has a name.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { NamedVariable, WidgetConfig } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { defaultWidgets } from '@microquant/widgets';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { addLanguage, chooseLocale, ENGLISH, PSEUDO_LOCALE } from '@microquant/model/core/i18n/locale';
import { pseudoLocalize } from '@microquant/model/core/i18n/pseudo';

import OutputValueVisualization, {
  buildCompatibleVizWidgetData,
} from './OutputValueVisualization.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

// The Viz Bricks these tests draw. Each one's component loads from its own chunk as it first
// draws, which on a busy machine can take longer than a test waits for it, so the chunks load
// first, and each test waits only for its component to render.
const DRAWN = ['Text Output', 'Table', 'Image', 'Markdown', 'Rich Text'];
beforeAll(async () => {
  const drawn = defaultWidgets.filter(({ config }) =>
    DRAWN.includes(config.subType)
  );
  expect(drawn.map(({ config }) => config.subType).sort()).toEqual(
    [...DRAWN].sort()
  );
  await Promise.all(drawn.map(({ load }) => load()));
}, 60_000);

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
  // The table's Viz Brick measures its card
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function draw(output: NamedVariable, result: NamedVariable) {
  await act(async () =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <OutputValueVisualization
            outputNamedValue={output}
            resultNamedValue={result}
            isComputing={false}
          />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
  // The widget's component, whose chunk has loaded, renders in place of its loader
  await vi.waitFor(() => {
    if (container.querySelector('.mantine-Loader-root')) throw new Error('loading');
  });
}

const card = () =>
  container.querySelector<HTMLElement>('[data-testid="output-viz-card"]');

it("draws the output's Viz Brick inside a card with a border, as a dagboard does", async () => {
  const output = {
    name: 'answer',
    type: 'str',
    container: 'scalar',
  } as NamedVariable;
  await draw(output, { ...output, value: 'forty-two' } as NamedVariable);

  expect(card()).not.toBeNull();
  expect(card()!.className).toContain('mantine-Card-root');
  expect(card()!.hasAttribute('data-with-border')).toBe(true);
  expect(card()!.textContent).toContain('forty-two');
});

it('names its Viz Brick picker, which its tooltip alone does not', async () => {
  const output = {
    name: 'table',
    type: 'unknown',
    container: 'dataframe',
  } as NamedVariable;
  await draw(output, {
    ...output,
    value: [{ symbol: 'AAPL' }],
  } as unknown as NamedVariable);

  expect(
    container.querySelector('input[aria-label="Change Viz Brick"]')
  ).not.toBeNull();
});

it('has no card when no Viz Brick shows the output', async () => {
  const output = {
    name: 'values',
    type: 'float',
    container: 'scalarmap',
  } as NamedVariable;
  await draw(output, { ...output, value: [] } as unknown as NamedVariable);

  expect(card()).toBeNull();
  expect(container.textContent).toContain(
    'No Viz Brick available for this output type.'
  );
});

it('draws an image, Markdown or HTML output as a dagboard does, not as its text', async () => {
  const png = { typeRef: 'image/png', value: 'iVBORw0KGgo=' };
  for (const [type, value] of [
    ['bytes', png],
    ['unknown', png],
  ] as const) {
    const output = { name: 'chart', type, container: 'scalar' } as NamedVariable;
    await draw(output, {
      ...output,
      type: 'bytes',
      value,
    } as unknown as NamedVariable);
    expect(card()!.querySelector('img')?.getAttribute('src'), type).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );
    expect(card()!.textContent).not.toContain('[object Object]');
  }

  const markdown = { name: 'notes', type: 'markdown', container: 'scalar' } as NamedVariable;
  await draw(markdown, { ...markdown, value: '# Title' } as NamedVariable);
  expect(card()!.querySelector('h1')?.textContent).toBe('Title');

  const html = { name: 'report', type: 'html', container: 'scalar' } as NamedVariable;
  await draw(html, { ...html, value: '<p><b>bold</b></p>' } as NamedVariable);
  await vi.waitFor(() => {
    if (!card()!.querySelector('strong, b')) throw new Error('drawing');
  });
  expect(card()!.textContent).toContain('bold');
  expect(card()!.textContent).not.toContain('<b>');
});

it("groups a series' Viz Bricks under names in the app's language", async () => {
  addLanguage(PSEUDO_LOCALE, async () => ({ pseudo: pseudoLocalize }));
  await chooseLocale({ language: PSEUDO_LOCALE, formats: null, timeZone: null });
  try {
    const bricks = ['Line Chart', 'Fan Chart', '3D Surface Plot'].map(
      (subType) => ({ subType }) as WidgetConfig
    );
    const groups = buildCompatibleVizWidgetData({
      container: 'series',
      compatibleVizWidgets: bricks,
    }) as { group: string; items: { value: string }[] }[];
    expect(groups.map(({ items }) => items.map(({ value }) => value))).toEqual(
      [['Line Chart'], ['Fan Chart'], ['3D Surface Plot']]
    );
    for (const { group } of groups) {
      // Each in the pseudo-locale's brackets, as t() shows it
      expect(group).toMatch(/^\[.+~+\]$/);
    }
  } finally {
    await chooseLocale(ENGLISH);
  }
});
