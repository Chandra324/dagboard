// Times on a day the browser's clock skips an hour: the pickers work with wall-clock times
// in a UTC Date's fields, which have no clock change, so a time that doesn't exist in the browser's
// time zone still goes in and comes back as typed.
import moment from 'moment';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { chooseLocale, ENGLISH } from '../i18n/locale.ts';
import {
  dateToLocalText,
  fromWallClock,
  fromWallTime,
  getCommonDateRanges,
  getCommonDates,
  localDay,
  parseLocalText,
  pickerDayToUtc,
  utcDay,
  utcToPickerDay,
  wallClock,
  wallTime,
} from './date-utils.ts';

const browserZone = process.env.TZ;

/** Runs the tests of a block with the browser's clock in `zone`. */
function inBrowserZone(zone: string) {
  beforeEach(() => {
    process.env.TZ = zone;
  });
  afterEach(async () => {
    process.env.TZ = browserZone;
    vi.useRealTimers();
    await chooseLocale(ENGLISH);
  });
}

describe('with the browser in Berlin, whose clock skips 02:00 to 03:00 on Mar 29 2026', () => {
  inBrowserZone('Europe/Berlin');
  // 02:30 on Mar 29 in Tokyo, a time Berlin's clock skips that day
  const tokyoNight = new Date('2026-03-28T17:30:00Z');

  test('a time chosen in Tokyo round-trips as typed', () => {
    expect(new Date(wallTime(tokyoNight, 'Asia/Tokyo')).toISOString()).toBe('2026-03-29T02:30:00.000Z');
    expect(fromWallTime(Date.UTC(2026, 2, 29, 2, 30), 'Asia/Tokyo')).toEqual(tokyoNight);
    expect(dateToLocalText(tokyoNight, 'YYYY-MM-DD HH:mm', 'Asia/Tokyo')).toBe('2026-03-29 02:30');
  });

  test('a time typed in Tokyo is that time there', () => {
    expect(parseLocalText('03/29/2026 02:30', 'MM/DD/YYYY HH:mm', 'Asia/Tokyo')).toEqual(tokyoNight);
  });

  test("a time the chosen time zone's own clock skips is read an hour on, as JavaScript does", () => {
    // 02:30 doesn't exist in Berlin that day: it's 03:30 CEST, 01:30 UTC
    expect(fromWallTime(Date.UTC(2026, 2, 29, 2, 30), 'Europe/Berlin')).toEqual(new Date('2026-03-29T01:30:00Z'));
    expect(fromWallTime(Date.UTC(2026, 2, 29, 2, 30), undefined)).toEqual(new Date(2026, 2, 29, 2, 30));
  });

  test('a time that happens twice, when the clock goes back, is the first', () => {
    // 02:30 on Oct 25 happens at 00:30 and 01:30 UTC in Berlin
    expect(fromWallTime(Date.UTC(2026, 9, 25, 2, 30), 'Europe/Berlin')).toEqual(new Date('2026-10-25T00:30:00Z'));
    expect(fromWallTime(Date.UTC(2026, 9, 25, 2, 30), undefined)).toEqual(new Date(2026, 9, 25, 2, 30));
    for (const time of ['2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z', '2026-10-25T02:30:00Z']) {
      const date = new Date(time);
      expect(fromWallClock(wallClock(date, 'Asia/Tokyo'), 'Asia/Tokyo'), time).toEqual(date);
    }
  });

  test("Tokyo's days are whole, today's included", async () => {
    vi.useFakeTimers({ now: tokyoNight, toFake: ['Date'] });
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    // Midnight on Mar 29 in Tokyo
    expect(getCommonDates(true).today).toEqual(new Date('2026-03-28T15:00:00Z'));
    expect(getCommonDateRanges().WTD.toDate).toEqual(tokyoNight);
    expect(utcDay(tokyoNight)).toEqual(new Date('2026-03-29T00:00:00Z'));
  });
});

describe('with the browser in Santiago, whose clock skips midnight on Sep 6 2026', () => {
  inBrowserZone('America/Santiago');

  test('a Date Picker day is that day at midnight in UTC', () => {
    expect(pickerDayToUtc('2026-09-06')).toEqual(new Date('2026-09-06T00:00:00Z'));
    expect(utcToPickerDay(new Date('2026-09-06T00:00:00Z'))).toBe('2026-09-06');
  });

  test("the day starts at 01:00, when the clock jumps to it", () => {
    // 00:00 -04:00 is skipped: the day's first time is 01:00 -03:00, 04:00 UTC
    const start = localDay(new Date('2026-09-06T00:00:00Z'));
    expect(start).toEqual(new Date('2026-09-06T04:00:00Z'));
    expect(utcDay(start)).toEqual(new Date('2026-09-06T00:00:00Z'));
    expect(moment(start).format('YYYY-MM-DD HH:mm')).toBe('2026-09-06 01:00');
  });

  test("today's buttons give its days, the change day included", () => {
    vi.useFakeTimers({ now: new Date('2026-09-06T15:00:00Z'), toFake: ['Date'] });
    const days = getCommonDates(true);
    expect(days.today).toEqual(new Date('2026-09-06T04:00:00Z'));
    expect(days.daysAgo1).toEqual(new Date('2026-09-05T04:00:00Z'));
    expect(utcDay(days.today)).toEqual(new Date('2026-09-06T00:00:00Z'));
    expect(getCommonDates().today).toEqual(new Date('2026-09-06T00:00:00Z'));
  });
});
