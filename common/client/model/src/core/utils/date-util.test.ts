import moment from 'moment';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { addLanguage, chooseLocale, ENGLISH } from '../i18n/locale.ts';
import {
  cellTimeText,
  dateToLocalText,
  dateToUtcText,
  fromWallClock,
  fromZoneTime,
  getCommonDateRanges,
  getCommonDates,
  localDay,
  localMoment,
  parseLocalText,
  timestampToNumber,
  utcDay,
  wallClock,
  zoneOffset,
  zoneTime,
} from './date-utils.ts';

describe('date-utils tester', () => {
  test('timestampToNumber', () => {
    const expectedVal = 1743465600000;
    expect(timestampToNumber('2025-04-01T00:00:00Z')).toBe(expectedVal);
  });
  test('timestampToNumber reads the forms protojson writes as moment does, without it', () => {
    const texts = [
      '2025-04-01T00:00:00Z',
      '2025-04-01T00:00:00.1Z',
      '2025-04-01T00:00:00.12Z',
      '2025-04-01T00:00:00.1234Z',
      '2025-04-01T00:00:00.1234567890Z',
      '2025-04-01T00:00:00.120Z',
      '2025-04-01T00:00:00.123456Z',
      '2025-04-01T00:00:00.123456789Z',
      '2025-04-01T00:00:00.999999999Z',
      '1969-12-31T23:59:59.999999999Z',
      '1950-06-15T12:00:00Z',
      '0001-01-01T00:00:00Z',
      '9999-12-31T23:59:59.999999999Z',
      '2024-02-29T12:00:00Z',
      '2025-04-01T05:30:00+05:30',
      '2025-04-01T00:00:00-08:00',
      '2025-04-01T00:00:00.5+01:00',
      '2025-04-01T00:00:00+0530',
      '2025-04-01T00:00:00z',
      '2025-04-01 00:00:00Z',
      '2025-0a-01T00:00:00Z',
      '2025-04-01T00:00:00',
      '2025-04-01',
      // Out of range, which moment reads as no time
      '2025-02-29T00:00:00Z',
      '2025-04-01T24:00:00Z',
      '',
    ];
    for (const text of texts) {
      expect(timestampToNumber(text), text).toEqual(moment.utc(text).valueOf());
    }
    expect(timestampToNumber('2025-04-01T00:00:00.123456789Z')).toBe(1743465600123);
    expect(timestampToNumber('2025-04-01T05:30:00+05:30')).toBe(1743465600000);
    expect(timestampToNumber('1969-12-31T23:59:59.5Z')).toBe(-500);
  });
  test('dateToText', () => {
    const dateStr = '2025-04-01T00:00:00Z';
    const newDate = new Date(timestampToNumber(dateStr));
    expect(dateToUtcText(newDate, 'YYYY-MM-DD[T]HH:mm:ss[Z]')).toBe(dateStr);
  });
});

// The chosen time zone: how times are shown and read, never the instants themselves
describe('local times', () => {
  // 20:30 on Oct 28 in UTC: 05:30 on Oct 29 in Tokyo, and 16:30 on Oct 28 in New York
  const evening = new Date(Date.UTC(2026, 9, 28, 20, 30));

  afterEach(async () => {
    vi.useRealTimers();
    await chooseLocale(ENGLISH);
  });

  test("are the browser's while the time zone is Automatic", () => {
    expect(zoneOffset(evening)).toBe(-evening.getTimezoneOffset());
    expect(dateToLocalText(evening, 'YYYY-MM-DD HH:mm')).toBe(moment(evening).format('YYYY-MM-DD HH:mm'));
    expect(wallClock(evening).getTime()).toBe(evening.getTime());
    expect(fromWallClock(evening).getTime()).toBe(evening.getTime());
  });

  test('are in the chosen time zone, on the day it is there', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    expect(zoneOffset(evening)).toBe(9 * 60);
    expect(dateToLocalText(evening, 'YYYY-MM-DD HH:mm')).toBe('2026-10-29 05:30');
    expect(localMoment(evening).isSame(new Date(Date.UTC(2026, 9, 28, 15)), 'day')).toBe(true);
    expect(parseLocalText('10/29/2026 05:30', 'MM/DD/YYYY HH:mm')).toEqual(evening);
    expect(isNaN(parseLocalText('not a date', 'MM/DD/YYYY HH:mm').getTime())).toBe(true);

    const wall = wallClock(evening);
    expect([wall.getDate(), wall.getHours(), wall.getMinutes()]).toEqual([29, 5, 30]);
    expect(fromWallClock(wall)).toEqual(evening);
  });

  test('follow summer time where the chosen time zone has it', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'America/New_York' });
    expect(dateToLocalText(evening, 'YYYY-MM-DD HH:mm')).toBe('2026-10-28 16:30');
    expect(dateToLocalText(new Date(Date.UTC(2026, 11, 1, 20, 30)), 'HH:mm')).toBe('15:30');
    // 09:00 on each side of the change on Nov 1
    expect(parseLocalText('10/31/2026 09:00', 'MM/DD/YYYY HH:mm')).toEqual(new Date(Date.UTC(2026, 9, 31, 13)));
    expect(parseLocalText('11/02/2026 09:00', 'MM/DD/YYYY HH:mm')).toEqual(new Date(Date.UTC(2026, 10, 2, 14)));
  });

  test("start the inputs' days at the chosen time zone's midnight", async () => {
    vi.useFakeTimers({ now: evening, toFake: ['Date'] });
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    const days = getCommonDates(true);
    expect(days.today).toEqual(new Date(Date.UTC(2026, 9, 28, 15)));
    expect(days.daysAgo1).toEqual(new Date(Date.UTC(2026, 9, 27, 15)));
    expect(getCommonDates().today).toEqual(new Date(Date.UTC(2026, 9, 28)));
    const ranges = getCommonDateRanges();
    // The week of Thursday Oct 29 in Tokyo starts on Sunday Oct 25
    expect(ranges.WTD).toEqual({ fromDate: new Date(Date.UTC(2026, 9, 24, 15)), toDate: evening });
    expect(ranges.MTD.fromDate).toEqual(new Date(Date.UTC(2026, 8, 30, 15)));
  });

  test("start the week buttons' weeks on the formats' first day", async () => {
    // Monday Nov 2 2026, 10:00 in UTC
    const monday = new Date(Date.UTC(2026, 10, 2, 10));
    vi.useFakeTimers({ now: monday, toFake: ['Date'] });

    await chooseLocale({ ...ENGLISH, formats: 'en-GB', timeZone: 'UTC' });
    const british = getCommonDateRanges();
    expect(british.lastWeek).toEqual({
      fromDate: new Date(Date.UTC(2026, 9, 26)),
      toDate: new Date(Date.UTC(2026, 10, 1, 23, 59, 59, 999)),
    });
    expect(british.WTD).toEqual({ fromDate: new Date(Date.UTC(2026, 10, 2)), toDate: monday });

    await chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' });
    const american = getCommonDateRanges();
    expect(american.lastWeek).toEqual({
      fromDate: new Date(Date.UTC(2026, 9, 25)),
      toDate: new Date(Date.UTC(2026, 9, 31, 23, 59, 59, 999)),
    });
    expect(american.WTD).toEqual({ fromDate: new Date(Date.UTC(2026, 10, 1)), toDate: monday });

    // A week from Saturday, given, on a Friday
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 6, 10)));
    expect(getCommonDateRanges(6).WTD.fromDate).toEqual(new Date(Date.UTC(2026, 9, 31)));
    expect(getCommonDateRanges(6).lastWeek.fromDate).toEqual(new Date(Date.UTC(2026, 9, 24)));
  });

  test("carry a date input's day as its start in UTC, whatever the time zone", async () => {
    for (const timeZone of ['Asia/Tokyo', 'Pacific/Honolulu', null]) {
      await chooseLocale({ ...ENGLISH, timeZone });
      const day = localDay(new Date(Date.UTC(2026, 9, 28)));
      expect(dateToLocalText(day, 'YYYY-MM-DD HH:mm')).toBe('2026-10-28 00:00');
      expect(utcDay(day)).toEqual(new Date(Date.UTC(2026, 9, 28)));
    }
  });
});

// What charts and tables show in the chosen time zone: the instants stay the same
describe("charts' and tables' times", () => {
  // 20:30 on Oct 28 in UTC: 05:30 on Oct 29 in Tokyo
  const evening = Date.UTC(2026, 9, 28, 20, 30);

  afterEach(async () => {
    await chooseLocale(ENGLISH);
  });

  test('stay as they are while the time zone is Automatic', () => {
    expect(zoneTime(evening)).toBe(evening);
    expect(fromZoneTime(evening)).toBe(evening);
    expect(cellTimeText(new Date(evening), 'YYYY-MM-DD HH:mm', 'datetime')).toBe('2026-10-28 20:30');
  });

  test("move by the chosen time zone's offset, and back", async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    expect(zoneTime(evening)).toBe(Date.UTC(2026, 9, 29, 5, 30));
    expect(fromZoneTime(Date.UTC(2026, 9, 29, 5, 30))).toBe(evening);
    expect(cellTimeText(new Date(evening), 'YYYY-MM-DD HH:mm', 'datetime')).toBe('2026-10-29 05:30');
  });

  test('follow summer time on each side of a change', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'America/New_York' });
    // 05:59 and 06:00 UTC on Nov 1 2026: 01:59 summer time, then 01:00 winter time
    const before = Date.UTC(2026, 10, 1, 5, 59);
    const after = Date.UTC(2026, 10, 1, 6);
    expect(zoneTime(before)).toBe(Date.UTC(2026, 10, 1, 1, 59));
    expect(zoneTime(after)).toBe(Date.UTC(2026, 10, 1, 1));
    expect(fromZoneTime(Date.UTC(2026, 10, 1, 12))).toBe(Date.UTC(2026, 10, 1, 17));
    expect(fromZoneTime(Date.UTC(2026, 9, 31, 12))).toBe(Date.UTC(2026, 9, 31, 16));
  });

  test("keep a date column's day in any time zone", async () => {
    const day = new Date(Date.UTC(2026, 9, 28));
    for (const timeZone of ['Asia/Tokyo', 'Pacific/Honolulu', null]) {
      await chooseLocale({ ...ENGLISH, timeZone });
      expect(cellTimeText(day, 'YYYY-MM-DD', 'date')).toBe('2026-10-28');
    }
  });
});

describe("a format's names of months and weekdays", () => {
  const OCT_5 = new Date('2026-10-05T12:00:00Z');
  afterEach(() => chooseLocale(ENGLISH));

  test("are in the chosen language where the date is only shown", async () => {
    addLanguage('de', async () => ({ catalog: {} }));
    addLanguage('fr', async () => ({ catalog: {} }));
    await chooseLocale({ ...ENGLISH, language: 'de', timeZone: 'UTC' });
    expect(cellTimeText(OCT_5, 'DD. MMMM YYYY', 'date')).toBe('05. Oktober 2026');
    expect(cellTimeText(OCT_5, 'dddd, D MMM', 'datetime')).toBe('Montag, 5 Okt.');
    expect(dateToUtcText(OCT_5, 'MMMM', true)).toBe('Oktober');
    expect(dateToLocalText(OCT_5, 'dd D MMMM', 'UTC', true)).toBe('M 5 Oktober');
    await chooseLocale({ ...ENGLISH, language: 'fr', timeZone: 'UTC' });
    expect(cellTimeText(OCT_5, 'dddd D MMMM YYYY', 'date')).toBe('lundi 5 octobre 2026');
  });

  test("stay English where the text is read back, and moment's own locale stays English", async () => {
    addLanguage('de', async () => ({ catalog: {} }));
    await chooseLocale({ ...ENGLISH, language: 'de', timeZone: 'UTC' });
    expect(cellTimeText(OCT_5, 'MMMM', 'date')).toBe('Oktober');
    expect(dateToUtcText(OCT_5, 'DD MMM YYYY')).toBe('05 Oct 2026');
    expect(moment.locale()).toBe('en');
    expect(moment.utc(OCT_5).format('MMMM')).toBe('October');
  });

  test('are English in English, and numeric formats are the same in every language', async () => {
    expect(cellTimeText(OCT_5, 'DD MMMM YYYY', 'date')).toBe('05 October 2026');
    addLanguage('de', async () => ({ catalog: {} }));
    await chooseLocale({ ...ENGLISH, language: 'de', timeZone: 'UTC' });
    expect(cellTimeText(OCT_5, 'YYYY-MM-DD HH:mm', 'datetime')).toBe('2026-10-05 12:00');
  });
});
