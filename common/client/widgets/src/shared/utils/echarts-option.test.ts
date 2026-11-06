import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, describe, expect, it } from 'vitest';

import { formatTime, hasTimeAxis, inDays, inTimeZone, movesTimes, valueAxis } from './echarts-option.ts';

addLanguage('de', async () => ({ catalog: {} }));

// 20:30 on Oct 28 UTC: 05:30 on Oct 29 in Tokyo, 9 hours on
const EVENING = Date.UTC(2026, 9, 28, 20, 30);
const TOKYO = EVENING + 9 * 3600_000;

describe('inTimeZone', () => {
  afterEach(() => chooseLocale(ENGLISH));

  it('leaves the option as it is where the time zone is "Automatic"', () => {
    const option = {
      xAxis: { type: 'time' },
      series: [{ data: [[EVENING, 1]] }],
    };
    expect(inTimeZone(option)).toBe(option);
  });

  it("moves the times on a time axis by the chosen time zone's offset, drawn in UTC", async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    const option = inTimeZone({
      xAxis: [{ type: 'time', min: EVENING }, { type: 'time' }],
      yAxis: { type: 'value' },
      series: [
        { type: 'line', data: [[EVENING, 1], null] },
        { type: 'line', xAxisIndex: 1, data: [{ value: [EVENING, 2] }] },
        // ECharts' candles, whose time is the dimension `encode` names
        {
          type: 'candlestick',
          encode: { x: 0, y: [1, 2, 3, 4] },
          data: [[EVENING, 1, 2, 0, 3]],
        },
      ],
    });
    expect(option).toMatchObject({
      useUTC: true,
      xAxis: [{ type: 'time', min: TOKYO }, { type: 'time' }],
      yAxis: { type: 'value' },
      series: [
        { data: [[TOKYO, 1], null] },
        { data: [{ value: [TOKYO, 2] }] },
        { data: [[TOKYO, 1, 2, 0, 3]] },
      ],
    });
  });

  it('moves the times on a chart turned on its side, along its y axis', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    const option = inTimeZone({
      xAxis: [{ type: 'value' }],
      yAxis: { type: 'time', inverse: true },
      series: [{ type: 'bar', xAxisIndex: 0, data: [[5, EVENING]] }],
    });
    expect(option.series).toEqual([
      { type: 'bar', xAxisIndex: 0, data: [[5, TOKYO]] },
    ]);
    expect(hasTimeAxis(option)).toEqual({ x: false, y: true });
  });

  // Midnight UTC on Oct 28 and 29: days, as a date column and a series of days arrive
  const DAYS = [Date.UTC(2026, 9, 28), Date.UTC(2026, 9, 29)];

  it.each([['"Automatic"', null], ['New York', 'America/New_York'], ['Tokyo', 'Asia/Tokyo']])(
    'draws a chart of days as they are, in UTC, with %s chosen',
    async (_, timeZone) => {
      await chooseLocale({ ...ENGLISH, timeZone });
      const option = inTimeZone({
        xAxis: { type: 'time' },
        yAxis: { type: 'value' },
        series: [{ type: 'line', data: DAYS.map((day, i) => [day, i]) }],
      });
      expect(option).toMatchObject({
        useUTC: true,
        series: [{ data: [[DAYS[0], 0], [DAYS[1], 1]] }],
      });
      // The axis pointer's label, the header of the axis's tooltip, writes the day alone
      const { formatter } = (option.xAxis as { axisPointer: { label: { formatter: (p: { value: number }) => string } } })
        .axisPointer.label;
      expect(formatter({ value: DAYS[1]! })).toBe('2026-10-29');
      expect(movesTimes(option)).toBe(false);
    }
  );

  it('takes a chart as one of days only where every time on a time axis is a midnight UTC', () => {
    const line = (times: number[]) => ({
      xAxis: { type: 'time' },
      series: [{ data: times.map((time) => [time, 1]) }],
    });
    expect(inDays(line(DAYS))).toBe(true);
    // Before 1970 too
    expect(inDays(line([Date.UTC(1958, 2, 1)]))).toBe(true);
    expect(inDays(line([...DAYS, EVENING]))).toBe(false);
    expect(inDays({ xAxis: { type: 'value' }, series: [{ data: [[DAYS[0], 1]] }] })).toBe(false);
    // A chart turned on its side, its times along the y axis
    expect(inDays({ xAxis: { type: 'value' }, yAxis: { type: 'time' }, series: [{ data: [[5, EVENING]] }] })).toBe(false);
    expect(movesTimes(line([EVENING]))).toBe(true);
  });

  it('leaves a chart without a time axis as it is', async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    const option = {
      xAxis: { type: 'value' },
      series: [{ data: [[EVENING, 1]] }],
    };
    expect(inTimeZone(option)).toBe(option);
  });
});

describe('formatTime and valueAxis in the chosen language and formats', () => {
  afterEach(() => chooseLocale(ENGLISH));
  const label = (value: number) =>
    (valueAxis().axisLabel as { formatter: (value: number) => string }).formatter(value);

  it("names the months in German, in the chosen time zone", async () => {
    await chooseLocale({ language: 'de', formats: null, timeZone: 'Asia/Tokyo' });
    expect(formatTime(Date.UTC(2025, 9, 3, 20), '{d} {MMM}')).toBe('4 Okt');
    expect(formatTime(Date.UTC(2025, 2, 15), '{MMM}')).toBe('Mrz');
    expect(formatTime(Date.UTC(2025, 4, 15), '{MMM}')).toBe('Mai');
  });

  it("labels a value axis with no format in the chosen formats", async () => {
    await chooseLocale({ language: 'de', formats: 'de-DE', timeZone: 'Asia/Tokyo' });
    expect([0.5, 2.25, 1500, 1_234_567, 2.5e9].map(label)).toEqual(['0,5', '2,25', '1.500', '1,23\u00a0Mio.', '2,5\u00a0Mrd.']);
  });

  it("labels a value axis with a Config format in the chosen formats", async () => {
    await chooseLocale({ language: 'de', formats: 'de-DE', timeZone: null });
    const formatted = (value: number) =>
      (valueAxis({ format: '{value:.1f} %', log: false, opposite: false, plotLines: [] }).axisLabel as { formatter: (value: number) => string }).formatter(value);
    expect([0.5, 1500].map(formatted)).toEqual(['0,5 %', '1.500,0 %']);
  });

  it('keeps English as it was', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'Asia/Tokyo' });
    expect(formatTime(Date.UTC(2025, 9, 3, 20), '{d} {MMM}')).toBe('4 Oct');
    expect(formatTime(Date.UTC(2025, 2, 15), '{MMM}')).toBe('Mar');
    expect([0.5, 2.25, 1500, 1_234_567, 2.5e9].map(label)).toEqual(['0.5', '2.25', '1.5K', '1.23M', '2.5B']);
  });
});
