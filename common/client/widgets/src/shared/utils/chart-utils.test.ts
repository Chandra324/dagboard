import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { afterEach, describe, expect, it, test } from 'vitest';

import {
  abbreviateNumber,
  colorBarBound,
  configYAxisHasFormatterOrFormat,
  formatChartNumber,
  formatChartValue,
  formatTooltipValue,
  nearestPoint,
  rangeOfSelection,
  sameValues,
} from './chart-utils.ts';

describe('configYAxisHasFormatterOrFormat', () => {
  test('returns true when yAxis is an array with formatter defined', () => {
    const config = {
      yAxis: [
        {
          labels: {
            formatter: () => 'test',
          },
        },
      ],
    };
    expect(configYAxisHasFormatterOrFormat(config)).toBe(true);
  });

  test('returns true when yAxis is an array with format defined', () => {
    const config = {
      yAxis: [
        {
          labels: {
            format: '{text}%',
          },
        },
      ],
    };
    expect(configYAxisHasFormatterOrFormat(config)).toBe(true);
  });

  test('returns true when yAxis is an object with format', () => {
    const config = {
      yAxis: {
        labels: {
          format: '{value}%',
        },
      },
    };
    expect(configYAxisHasFormatterOrFormat(config)).toBe(true);
  });

  test('returns false when yAxis is an array with no formatter or format', () => {
    const config = {
      yAxis: [
        {
          labels: {
            style: { color: '#fff' },
          },
        },
      ],
    };
    expect(configYAxisHasFormatterOrFormat(config)).toBe(false);
  });

  test('returns false when yAxis is not defined', () => {
    const config = {};
    expect(configYAxisHasFormatterOrFormat(config)).toBe(false);
  });
});

describe('abbreviateNumber', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test('abbreviates thousands and more, to two decimals, and leaves smaller numbers', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(abbreviateNumber(999)).toBe('999');
    expect(abbreviateNumber(-0)).toBe('0');
    expect(abbreviateNumber(1500)).toBe('1.5K');
    expect(abbreviateNumber(-2_000_000)).toBe('-2M');
    expect(abbreviateNumber(3_256_000_000)).toBe('3.26B');
    expect(abbreviateNumber(0.25)).toBe('0.25');
    expect(abbreviateNumber(0.30000000000000004)).toBe('0.30000000000000004');
    expect([0.5, 2.25, 1500, 1_234_567, 2.5e9].map(abbreviateNumber)).toEqual(['0.5', '2.25', '1.5K', '1.23M', '2.5B']);
  });

  test("writes the chosen formats' separators and abbreviations", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect([0.5, 2.25, 1500, 1_234_567, 2.5e9].map(abbreviateNumber)).toEqual(['0,5', '2,25', '1.500', '1,23\u00a0Mio.', '2,5\u00a0Mrd.']);
    await chooseLocale({ ...ENGLISH, formats: 'fr-FR' });
    expect(abbreviateNumber(1500)).toBe('1,5\u00a0k');
  });
});

describe('colorBarBound', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test("rounds to two decimals in the chosen formats", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(colorBarBound(0.256)).toBe('0.26');
    expect(colorBarBound(-3)).toBe('-3');
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(colorBarBound(0.256)).toBe('0,26');
  });
});

describe('nearestPoint', () => {
  const lines = [
    {
      data: [
        [1000, 10],
        [2000, 20],
        [3000, 30],
      ],
    },
    {
      data: [
        [1000, 100],
        [2000, 200],
      ],
    },
  ];

  test('finds the nearest timestamp, and the series whose value there is nearest the click', () => {
    expect(nearestPoint(lines, 1900, () => 190)).toEqual({
      series: 1,
      timestamp: 2000,
    });
    expect(nearestPoint(lines, 2200, () => 25)).toEqual({
      series: 0,
      timestamp: 2000,
    });
  });

  test('takes the only series with a point at the nearest timestamp', () => {
    expect(nearestPoint(lines, 2900, () => 200)).toEqual({
      series: 0,
      timestamp: 3000,
    });
  });

  test("takes the first series when the click's height is unknown, and none without points", () => {
    expect(nearestPoint(lines, 1000, () => undefined)).toEqual({
      series: 0,
      timestamp: 1000,
    });
    expect(nearestPoint([{ data: [] }], 1000, () => 0)).toBeUndefined();
  });
});

describe('formatChartNumber', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test("drops a sum's float noise, and groups the digits", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(formatChartNumber(3365551.0100000002)).toBe('3,365,551.01');
    expect(formatChartNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatChartNumber(1.0000000000000002)).toBe('1');
    expect(formatChartNumber(-1234.56789)).toBe('-1,234.5679');
  });

  test('shows an integer without decimals', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(formatChartNumber(1200)).toBe('1,200');
    expect(formatChartNumber(0)).toBe('0');
    expect(formatChartNumber(-0)).toBe('0');
  });

  test("keeps a small value's digits, and a tiny one's in scientific notation", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(formatChartNumber(0.000123)).toBe('0.000123');
    expect(formatChartNumber(-0.0001234567)).toBe('-0.0001235');
    expect(formatChartNumber(1.5e-9)).toBe('1.5E-9');
  });

  test("writes the chosen formats' grouping and decimal signs", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(formatChartNumber(3365551.0100000002)).toBe('3.365.551,01');
    expect(formatChartNumber(0.000123)).toBe('0,000123');
  });

  test('writes a number that is not finite as JavaScript does', () => {
    expect(formatChartNumber(NaN)).toBe('NaN');
    expect(formatChartNumber(-Infinity)).toBe('-Infinity');
  });
});

describe('formatTooltipValue', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test('formats numbers alone or in an array, and leaves other values as text', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    expect(formatTooltipValue(2.0000000000000004)).toBe('2');
    expect(formatTooltipValue([1.1, 2.2000000000000002, null])).toEqual([
      '1.1',
      '2.2',
      '-',
    ]);
    expect(formatTooltipValue('Q1')).toBe('Q1');
    expect(formatTooltipValue(undefined)).toBe('-');
    expect(formatChartValue(undefined)).toBe('');
  });
});

describe('rangeOfSelection', () => {
  it('gives the first and last times of a range output, in any order, past missing ones', () => {
    expect(
      rangeOfSelection([
        {
          name: 'timestamp',
          type: 'date',
          isIndex: true,
          values: [
            new Date('2024-03-01T00:00:00Z'),
            null,
            new Date('2024-01-01T00:00:00Z'),
            new Date('2024-02-01T00:00:00Z'),
          ],
        },
        { name: 'id', type: 'str', isIndex: true, values: ['A', 'A', 'A', 'A'] },
      ] as TableType)
    ).toEqual([Date.UTC(2024, 0, 1), Date.UTC(2024, 2, 1)]);
  });

  it('gives none for an empty range or none at all', () => {
    expect(
      rangeOfSelection([
        { name: 'timestamp', type: 'date', isIndex: true, values: [] },
      ] as TableType)
    ).toBeUndefined();
    expect(rangeOfSelection([])).toBeUndefined();
    expect(rangeOfSelection(undefined)).toBeUndefined();
  });
});

describe('sameValues', () => {
  const range = [
    { name: 'timestamp', type: 'date', isIndex: true, values: [new Date(1000)] },
    { name: '', type: 'float', values: [1.5] },
  ] as TableType;

  it('holds for the same columns and values, whatever else the columns carry', () => {
    expect(
      sameValues(range, [
        { name: 'timestamp', type: 'date', values: [new Date(1000)] },
        { name: '', type: 'float', isIndex: false, values: [1.5] },
      ] as TableType)
    ).toBe(true);
  });

  it('fails for other values, other columns, or nothing held', () => {
    expect(
      sameValues(range, [range[0]!, { ...range[1]!, values: [2] }] as TableType)
    ).toBe(false);
    expect(sameValues(range, [range[0]!] as TableType)).toBe(false);
    expect(sameValues(range, undefined)).toBe(false);
  });

  it('fails for an output that holds no value, as a saved dagboard reads one back', () => {
    expect(sameValues(range, null)).toBe(false);
  });
});
