// @vitest-environment jsdom
// A dagboard card's "when" line: minutes and hours while it's under a day, then the
// calendar days in the chosen time zone, so "yesterday" is the day before today's date there, then
// the date.
import de from '@microquant/model/core/i18n/catalogs/de.json';
import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, describe, expect, test } from 'vitest';
import { dagboardLine, updatedWhen } from './Dagboards.tsx';

addLanguage('de', async () => ({ catalog: de }));

/** `updatedWhen` of a save at `at`, seen at `now`. */
const when = (at: Date, now: Date) => updatedWhen(at.toISOString(), now);

describe('updatedWhen', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test('says "yesterday" only for the day before today', () => {
    // Saved at 00:15 today, seen at 23:50
    expect(when(new Date(2026, 10, 2, 0, 15), new Date(2026, 10, 2, 23, 50))).toBe('24 hours ago');
    // Saved at 23:00 two days ago, seen at 01:00
    expect(when(new Date(2026, 10, 1, 23, 0), new Date(2026, 10, 3, 1, 0))).toBe('2 days ago');
    // Saved at 23:00 yesterday, seen at 23:50 today
    expect(when(new Date(2026, 10, 1, 23, 0), new Date(2026, 10, 2, 23, 50))).toBe('yesterday');
  });

  test('rounds to the minute, then to the hour', () => {
    const now = new Date(2026, 10, 2, 12, 0);
    const before = (minutes: number) => when(new Date(now.getTime() - minutes * 60_000), now);
    expect(before(0.4)).toBe('just now');
    expect(before(5)).toBe('5 minutes ago');
    expect(before(59.4)).toBe('59 minutes ago');
    expect(before(59.6)).toBe('1 hour ago');
    expect(before(3 * 60)).toBe('3 hours ago');
  });

  test('keeps the hours until the day turns, under a day', () => {
    const now = new Date(2026, 10, 2, 23, 50);
    // 23.6 hours ago: 00:14 today
    expect(when(new Date(now.getTime() - 23.6 * 3_600_000), now)).toBe('24 hours ago');
    // 23.6 hours ago, across midnight: 00:44 yesterday, seen at 00:20
    const night = new Date(2026, 10, 3, 0, 20);
    expect(when(new Date(night.getTime() - 23.6 * 3_600_000), night)).toBe('yesterday');
    // Under 23.5 hours, across midnight, it's still hours
    expect(when(new Date(2026, 10, 2, 23, 0), new Date(2026, 10, 3, 1, 0))).toBe('2 hours ago');
  });

  test('counts the days in the chosen time zone', async () => {
    // 14:30Z on Nov 1 is 23:30 on Nov 1 in Tokyo; 15:30Z on Nov 2 is 00:30 on Nov 3 there
    const at = new Date(Date.UTC(2026, 10, 1, 14, 30));
    const now = new Date(Date.UTC(2026, 10, 2, 15, 30));
    await chooseLocale({ ...ENGLISH, timeZone: 'UTC' });
    expect(when(at, now)).toBe('yesterday');
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    expect(when(at, now)).toBe('2 days ago');
  });

  test('gives the date after a week, with the year once it is another year', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' });
    const now = new Date(Date.UTC(2026, 10, 9, 12, 0));
    expect(when(new Date(Date.UTC(2026, 10, 3, 12, 0)), now)).toBe('6 days ago');
    expect(when(new Date(Date.UTC(2026, 10, 2, 12, 0)), now)).toBe('Nov 2');
    expect(when(new Date(Date.UTC(2025, 10, 2, 12, 0)), now)).toBe('Nov 2, 2025');
    expect(when(new Date(Date.UTC(2025, 11, 31, 23, 0)), new Date(Date.UTC(2026, 0, 2, 9, 0)))).toBe('2 days ago');
  });

  test('says the relative times in the language, not the formats', async () => {
    const now = new Date(Date.UTC(2026, 10, 2, 12, 0));
    const lines = () =>
      [10 / 60, 5, 3 * 60, 24 * 60, 3 * 24 * 60].map((minutes) => dagboardLine(when(new Date(now.getTime() - minutes * 60_000), now), 3));
    await chooseLocale({ language: 'en', formats: 'de-DE', timeZone: 'UTC' });
    expect(lines()).toEqual(['Just now · 3 bricks', '5 minutes ago · 3 bricks', '3 hours ago · 3 bricks', 'Yesterday · 3 bricks', '3 days ago · 3 bricks']);
    await chooseLocale({ language: 'de', formats: 'en-US', timeZone: 'UTC' });
    expect(lines()).toEqual(['Gerade eben · 3 Bricks', 'Vor 5 Minuten · 3 Bricks', 'Vor 3 Stunden · 3 Bricks', 'Gestern · 3 Bricks', 'Vor 3 Tagen · 3 Bricks']);
    // The date after a week keeps the formats
    expect(when(new Date(Date.UTC(2026, 9, 2, 12, 0)), now)).toBe('Oct 2');
    await chooseLocale({ language: 'en', formats: 'de-DE', timeZone: 'UTC' });
    expect(when(new Date(Date.UTC(2026, 9, 2, 12, 0)), now)).toBe('2. Okt.');
  });

  test('is undefined without a time', () => {
    expect(updatedWhen('')).toBeUndefined();
    expect(updatedWhen('not a date')).toBeUndefined();
  });
});
