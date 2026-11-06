// @vitest-environment jsdom
// The graph's legends name each state and each kind of box mid-line, in the case the language
// writes those words there: lowercase in English but for the product names, and German's nouns
// capitalised.
import { act, type ReactElement } from 'react';
import { MantineProvider } from '@mantine/core';
import de from '@microquant/model/core/i18n/catalogs/de.json';
import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GraphLegend, { GraphKindLegend } from './GraphLegend.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

addLanguage('de', async () => ({ catalog: de }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // Mantine reads the colour scheme the browser prefers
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
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
  await chooseLocale(ENGLISH);
});

/** The words `legend` lists */
function words(legend: ReactElement): (string | null)[] {
  act(() => root.render(<MantineProvider>{legend}</MantineProvider>));
  return [...container.querySelectorAll('li')].map((item) => item.textContent);
}

describe("the graph's legends", () => {
  it('are lowercase in English, but for the product names', () => {
    expect(words(<GraphLegend editing />)).toEqual(['done', 'running', 'queued', 'failed', 'input']);
    expect(words(<GraphKindLegend link />)).toEqual(['input', 'Link Brick', 'Logic Brick', 'chart']);
  });

  it("keep German's nouns capitalised", async () => {
    await chooseLocale({ ...ENGLISH, language: 'de' });
    expect(words(<GraphLegend editing />)).toEqual(['fertig', 'läuft', 'in der Warteschlange', 'fehlgeschlagen', 'Eingabe']);
    expect(words(<GraphKindLegend link />)).toEqual(['Eingabe', 'Link Brick', 'Logic Brick', 'Diagramm']);
  });
});
