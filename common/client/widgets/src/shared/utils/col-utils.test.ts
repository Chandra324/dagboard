import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { afterEach, describe, expect, test } from 'vitest';

import { fileText, formatColumnValue, formatNumber } from './col-utils.ts';
import { getHeatmapColor } from './colors-util.ts';

const float: AnyColumnType = { name: 'f', type: 'float', values: [] };
const date: AnyColumnType = { name: 'd', type: 'date', values: [] };
const datetime: AnyColumnType = { name: 't', type: 'datetime', values: [] };

describe('a time', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test('is in the chosen time zone, or in UTC where it is "Automatic"', async () => {
    // 20:30 on Oct 28 UTC: 05:30 on Oct 29 in Tokyo
    const evening = new Date(Date.UTC(2026, 9, 28, 20, 30));
    const format = 'YYYY-MM-DD HH:mm';
    expect(formatColumnValue(datetime, evening, format)).toBe('2026-10-28 20:30');
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    expect(formatColumnValue(datetime, evening, format)).toBe('2026-10-29 05:30');
  });

  test('of a date column is its day in any time zone', async () => {
    const day = new Date(Date.UTC(2026, 9, 28));
    for (const timeZone of ['Asia/Tokyo', 'Pacific/Honolulu']) {
      await chooseLocale({ ...ENGLISH, timeZone });
      expect(formatColumnValue(date, day, 'YYYY-MM-DD')).toBe('2026-10-28');
    }
  });

  test('with no format is written as the Table writes it, its day west of UTC', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/New_York';
    try {
      const day = new Date(Date.UTC(2026, 0, 5));
      for (const format of [undefined, '']) {
        expect(formatColumnValue(date, day, format)).toBe('Jan 05 2026, 00:00:00');
      }
      await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
      const evening = new Date(Date.UTC(2026, 9, 28, 20, 30));
      expect(formatColumnValue(datetime, evening, undefined)).toBe('Oct 29 2026, 05:30:00');
    } finally {
      process.env.TZ = zone;
    }
  });

  test("with no format is in the chosen formats' digits once a user picks them, with no English month", async () => {
    const day = new Date(Date.UTC(2026, 9, 5));
    const evening = new Date(Date.UTC(2026, 9, 28, 20, 30, 15));
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(formatColumnValue(date, day, undefined)).toBe('05.10.2026');
    // A datetime is in UTC where the time zone is "Automatic", as it is in English's formats
    expect(formatColumnValue(datetime, evening, '')).toBe('28.10.2026, 20:30:15');
    await chooseLocale({ ...ENGLISH, formats: 'de-DE', timeZone: 'Asia/Tokyo' });
    expect(formatColumnValue(datetime, evening, undefined)).toBe('29.10.2026, 05:30:15');
    // A format of its own is still the column's
    expect(formatColumnValue(date, day, 'YYYY-MM-DD')).toBe('2026-10-05');
  });
});

describe('a number', () => {
  test('under 1e-6 in size is 0 at a format without an exponent, rather than NaN', () => {
    expect(formatColumnValue(float, 4.7e-109, '0.0000')).toBe('0.0000');
    expect(formatColumnValue(float, -3e-8, '0.00')).toBe('0.00');
    expect(formatColumnValue(float, 4.7e-109, '0.00e+0')).toBe('4.70e-109');
    expect(formatColumnValue(float, 5e-6, '0.000000')).toBe('0.000005');
  });

  test('of 1e21 and more in size has its digits at a format without an exponent, rather than NaN', () => {
    expect(formatNumber(1e21, '0,0.00')).toBe('1,000,000,000,000,000,000,000.00');
    expect(formatNumber(-3e24, '0,0.00')).toBe('-3,000,000,000,000,000,000,000,000.00');
    expect(formatNumber(1.5e22, '0.[00]')).toBe('15000000000000000000000');
    expect(formatNumber(-2e21, '($0,0)')).toBe('($2,000,000,000,000,000,000,000)');
    expect(formatNumber(1e20, '0.0%')).toBe('10000000000000000000000.0%');
    expect(formatNumber(1e21, '0.00e+0')).toBe('1.00e+21');
    expect(formatNumber(1e33, '0.0a')).toBe('1e+33');
  });

  test('is formatted so by every table and the Float Output, through formatNumber', () => {
    expect(formatNumber(3.9e-59, '0,0.[0000]')).toBe('0');
    expect(formatNumber(4.7e-109, '0.0000')).toBe('0.0000');
    expect(formatNumber(0.0123, '0.0000')).toBe('0.0123');
  });
});

describe('a currency', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test('other than $ is kept where the format writes it, with its decimals', () => {
    expect(formatNumber(1234.5, '€0,0.00')).toBe('€1,234.50');
    expect(formatNumber(-5, '€0,0.00')).toBe('-€5.00');
    expect(formatNumber(-5, '(€0,0.00)')).toBe('(€5.00)');
    expect(formatNumber(1234.5, '0,0.00 €')).toBe('1,234.50 €');
    expect(formatNumber(1234.5, 'USD 0,0.00')).toBe('USD 1,234.50');
    expect(formatNumber(1234.5, '0,0.00 USD')).toBe('1,234.50 USD');
    expect(formatNumber(1234.5, 'R$ 0,0.00')).toBe('R$ 1,234.50');
    expect(formatNumber(12, '0 days')).toBe('12 days');
  });

  test("keeps numeral's own letters and signs", () => {
    expect(formatNumber(1234.5, '$0,0.00')).toBe('$1,234.50');
    expect(formatNumber(1234.5, '0.0a')).toBe('1.2k');
    expect(formatNumber(2048, '0.0 b')).toBe('2.0 KB');
    expect(formatNumber(3, '0o')).toBe('3rd');
    expect(formatNumber(0.125, '0.00%')).toBe('12.50%');
    expect(formatNumber(1234.5, '0.00e+0')).toBe('1.23e+3');
  });

  test('takes the chosen separators in its number, not in its text', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(formatNumber(1234.5, '0,0.00 €')).toBe('1.234,50 €');
    expect(formatNumber(1234.5, 'Fr. 0,0.00')).toBe('Fr. 1.234,50');
  });
});

describe('a negative number that the format rounds to zero', () => {
  test('is zero, without a sign or a misplaced $', () => {
    expect(formatNumber(-0.004, '$0,0.00')).toBe('$0.00');
    expect(formatNumber(-0.004, '($0,0.00)')).toBe('$0.00');
    expect(formatNumber(-0.4, '$0,0')).toBe('$0');
    expect(formatNumber(-0.004, '€0,0.00')).toBe('€0.00');
    expect(formatNumber(-0.0001, '0.0%')).toBe('0.0%');
    // A negative that doesn't round to zero keeps its sign
    expect(formatNumber(-0.006, '$0,0.00')).toBe('-$0.01');
    expect(formatNumber(-0.001, '0.00%')).toBe('-0.10%');
  });
});

describe('NaN and the infinities', () => {
  test('are NaN, Infinity and -Infinity at any format, not 0', () => {
    expect(formatNumber(NaN, '0.00')).toBe('NaN');
    expect(formatNumber(Infinity, '0,0.0%')).toBe('Infinity');
    expect(formatNumber(-Infinity, '0.00')).toBe('-Infinity');
  });

  test("are so as the text a float column holds them as, in a table's cell and a card's field", () => {
    expect(formatColumnValue(float, 'NaN', '0.00')).toBe('NaN');
    expect(formatColumnValue(float, 'Infinity', '0.0%')).toBe('Infinity');
    expect(formatColumnValue(float, '-Infinity', '$0,0')).toBe('-Infinity');
    expect(formatNumber('NaN', '0,0.[0000]')).toBe('NaN');
    // Other numbers format as before
    expect(formatColumnValue(float, 0, '0.00')).toBe('0.00');
  });
});

describe("a number's separators", () => {
  afterEach(() => chooseLocale(ENGLISH));

  test("are the format's, English's, until a user picks formats or another language", async () => {
    expect(formatNumber(1234567.891, '0,0.00')).toBe('1,234,567.89');
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(formatNumber(1234567.891, '0,0.00')).toBe('1.234.567,89');
    expect(formatColumnValue(float, -0.5, '0.0%')).toBe('-50,0%');
    // fr-CH groups with a narrow no-break space, or another by the runtime's ICU data
    await chooseLocale({ ...ENGLISH, formats: 'fr-CH' });
    expect(formatNumber(1234.5, '$0,0.00')).toBe(`$${new Intl.NumberFormat('fr-CH', { minimumFractionDigits: 2 }).format(1234.5)}`);
  });

  test("with no format is JavaScript's digits, with the chosen formats' decimal separator", async () => {
    expect(formatColumnValue(float, 1234.5, undefined)).toBe('1234.5');
    expect(formatColumnValue(float, 1e-7, '')).toBe('1e-7');
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(formatColumnValue(float, 1234.5, undefined)).toBe('1234,5');
    expect(formatColumnValue(float, 0.05, '')).toBe('0,05');
    expect(formatColumnValue(float, -1.5e-7, undefined)).toBe('-1,5e-7');
  });
});

describe('a file', () => {
  test('shows as its type and size, and a file of no data as nothing', () => {
    const logo: AnyColumnType = { name: 'logo', type: 'bytes', values: [] };
    const png = { typeRef: 'image/png', value: 'iVBORw==' };
    expect(formatColumnValue(logo, png, undefined)).toBe('PNG Image, 4 bytes');
    expect(formatColumnValue(logo, png, '0.00')).toBe('PNG Image, 4 bytes');
    expect(fileText({ typeRef: 'image/png', value: '' })).toBe('');
    expect(fileText('text')).toBe('');
  });
});

describe('a missing element', () => {
  test('is a blank cell, with a format or without', () => {
    expect(formatColumnValue(float, null, undefined)).toBe('');
    expect(formatColumnValue(float, null, '0.00')).toBe('');
    expect(formatColumnValue(date, null, 'YYYY-MM-DD')).toBe('');
    expect(formatColumnValue(float, 1.5, '0.00')).toBe('1.50');
  });

  test('has no heatmap colour, and leaves the scale to the other values', () => {
    const colors = getHeatmapColor([-2, null, 2], ['#000', '#777', '#fff']);
    expect(colors[1]).toBeUndefined();
    expect(colors[0]!.hex()).toBe('#000000');
    expect(colors[2]!.hex()).toBe('#ffffff');
  });
});

describe('a heatmap column', () => {
  test('with NaN or an infinity leaves those cells uncoloured, and the scale to the others', () => {
    const scale = ['#000', '#777', '#fff'];
    // As a float column holds them, and as numbers
    for (const odd of ['NaN', 'Infinity', '-Infinity', NaN, Infinity]) {
      const colors = getHeatmapColor(
        [-2, odd as unknown as number, 2],
        scale
      );
      expect(colors[1], String(odd)).toBeUndefined();
      expect(colors[0]!.hex(), String(odd)).toBe('#000000');
      expect(colors[2]!.hex(), String(odd)).toBe('#ffffff');
    }
  });

  test('of zeros alone has the middle colour, not the grey of a missing one', () => {
    const colors = getHeatmapColor([0, null, 0], ['#000', '#777', '#fff']);
    expect(colors[0]!.hex()).toBe('#777777');
    expect(colors[1]).toBeUndefined();
    expect(colors[2]!.hex()).toBe('#777777');
  });
});
