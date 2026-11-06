// @vitest-environment jsdom
// The app's language, formats and time zone: read back from localStorage at start, kept
// there on each change, never elsewhere, with the page's lang and dir following the language, and
// the pseudo-locale in the tests' build, and each language that has a catalog. A tab follows what
// another tab saves.
import { appLanguages, chooseLocale, ENGLISH, localeChoice, PSEUDO_LOCALE, t } from '@microquant/model/core/i18n/locale';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCALE_KEY, startLocale } from '../src/locale.ts';

afterEach(async () => {
  await chooseLocale(ENGLISH);
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('startLocale', () => {
  it('starts in English, with nothing to wait for, where nothing is saved', () => {
    expect(startLocale()).toBeUndefined();
    expect(localeChoice()).toEqual(ENGLISH);
  });

  it('offers the pseudo-locale in the tests, and starts in a saved choice before the app renders', async () => {
    expect(appLanguages()).toContain(PSEUDO_LOCALE);
    localStorage.setItem(LOCALE_KEY, JSON.stringify({ language: PSEUDO_LOCALE, formats: 'en-GB', timeZone: 'Europe/Rome' }));
    await startLocale();
    expect(localeChoice()).toEqual({ language: PSEUDO_LOCALE, formats: 'en-GB', timeZone: 'Europe/Rome' });
    expect(t('Save')).toMatch(/^\[Šáṽé~+\]$/);
    expect(document.documentElement.lang).toBe(PSEUDO_LOCALE);
  });

  it('offers each language with a catalog, and loads its catalog once chosen', async () => {
    startLocale();
    expect(appLanguages()).toEqual(expect.arrayContaining(['en', 'de', 'es', 'fr', 'it', 'pt']));
    await chooseLocale({ language: 'it', formats: null, timeZone: null });
    expect(t('Save')).toBe('Salva');
    expect(t('{added, plural, =0 {None added} one {# source} other {# sources}}', { added: 2 })).toBe('2 origini');
  });

  it('keeps each later choice, with the page following it', async () => {
    startLocale();
    await chooseLocale({ language: 'en', formats: 'de-CH', timeZone: null });
    expect(JSON.parse(localStorage.getItem(LOCALE_KEY)!)).toEqual({ language: 'en', formats: 'de-CH', timeZone: null });
    expect(document.documentElement.lang).toBe('en');
  });

  it("follows the choice another tab saves, so this tab's next change keeps it", async () => {
    startLocale();
    // Tab A chooses Deutsch
    const saved = JSON.stringify({ language: 'de', formats: null, timeZone: null });
    localStorage.setItem(LOCALE_KEY, saved);
    window.dispatchEvent(new StorageEvent('storage', { key: LOCALE_KEY, newValue: saved, storageArea: localStorage }));
    await vi.waitFor(() => expect(localeChoice().language).toBe('de'));
    expect(document.documentElement.lang).toBe('de');
    // This tab, B, then changes the time zone
    await chooseLocale({ ...localeChoice(), timeZone: 'Asia/Tokyo' });
    expect(JSON.parse(localStorage.getItem(LOCALE_KEY)!)).toEqual({ language: 'de', formats: null, timeZone: 'Asia/Tokyo' });
  });

  it("doesn't save again what it follows from another tab", async () => {
    startLocale();
    const saved = JSON.stringify({ language: 'fr', formats: 'fr-CH', timeZone: null });
    localStorage.setItem(LOCALE_KEY, saved);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    window.dispatchEvent(new StorageEvent('storage', { key: LOCALE_KEY, newValue: saved, storageArea: localStorage }));
    await vi.waitFor(() => expect(localeChoice()).toEqual({ language: 'fr', formats: 'fr-CH', timeZone: null }));
    expect(setItem).not.toHaveBeenCalled();
  });

  it("starts in English where what's saved isn't a choice", async () => {
    localStorage.setItem(LOCALE_KEY, '{not json');
    await startLocale();
    expect(localeChoice()).toEqual(ENGLISH);
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
  });
});
