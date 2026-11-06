// @vitest-environment jsdom
// The first welcome's offer of the browser's language: which language it offers, if any, and
// the line, in that language, whose Use chooses it and whose × keeps English, either kept.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { chooseLocale, ENGLISH, localeChoice } from '@microquant/model/core/i18n/locale';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_OFFER_KEY, LanguageOffer, offeredLanguage } from '../src/home/language-offer.tsx';
import { LOCALE_KEY, startLocale } from '../src/locale.ts';
import { PRERENDERED_HOME_KEY } from '../src/prerendered-home.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OFFERED = ['en', 'it', 'pt', 'en-XA'];

beforeAll(() => {
  startLocale();
});

afterEach(async () => {
  await chooseLocale(ENGLISH);
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('offeredLanguage', () => {
  it("is the browser's first language that the app has, by its language alone", () => {
    expect(offeredLanguage(['it-IT', 'en-US'], OFFERED)).toBe('it');
    expect(offeredLanguage(['pt-BR'], OFFERED)).toBe('pt');
    expect(offeredLanguage(['ja-JP', 'it'], OFFERED)).toBe('it');
  });

  it('is none where the browser prefers English first, or no language the app has', () => {
    expect(offeredLanguage(['en-GB', 'it-IT'], OFFERED)).toBeUndefined();
    expect(offeredLanguage(['ja-JP', 'ko'], OFFERED)).toBeUndefined();
    expect(offeredLanguage([], OFFERED)).toBeUndefined();
    expect(offeredLanguage(['en-XA'], OFFERED)).toBeUndefined();
  });

  it('is none once a language is chosen, the offer answered, or the home has shown dagboards', () => {
    for (const [key, value] of [[LOCALE_KEY, JSON.stringify(ENGLISH)], [LANGUAGE_OFFER_KEY, 'answered'], [PRERENDERED_HOME_KEY, 'off']]) {
      localStorage.setItem(key!, value!);
      expect(offeredLanguage(['it-IT'], OFFERED), key).toBeUndefined();
      localStorage.clear();
    }
  });

  it('is none where the browser keeps nothing, since no answer could be kept', () => {
    expect(offeredLanguage(['it-IT'], OFFERED, () => { throw new Error('no storage'); })).toBeUndefined();
  });
});

describe('The offer', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(async () => {
    vi.stubGlobal('navigator', { ...navigator, languages: ['it-IT', 'en'] });
    window.matchMedia = vi.fn((query: string) => ({
      matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<MantineProvider><LanguageOffer /></MantineProvider>));
    await vi.waitFor(() => expect(container.textContent).toContain('Usa Italiano'));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('says it in Italian, and its Use chooses Italian, which it keeps', async () => {
    expect(container.textContent).toContain('dagboard.ai è disponibile anche in Italiano.');
    expect(container.querySelector('[lang="it"]')).not.toBeNull();
    const use = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Usa Italiano')!;
    await act(async () => use.click());
    await vi.waitFor(() => expect(localeChoice().language).toBe('it'));
    expect(container.querySelector('[data-testid="language-offer"]')).toBeNull();
    expect(localStorage.getItem(LANGUAGE_OFFER_KEY)).toBe('answered');
  });

  it('keeps English with its ×, which it keeps', async () => {
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Mantieni l’inglese"]')!.click());
    expect(container.querySelector('[data-testid="language-offer"]')).toBeNull();
    expect(localeChoice()).toEqual(ENGLISH);
    expect(localStorage.getItem(LANGUAGE_OFFER_KEY)).toBe('answered');
  });
});
