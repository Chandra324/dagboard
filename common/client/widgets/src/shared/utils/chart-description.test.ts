import de from '@microquant/model/core/i18n/catalogs/de.json';
import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, describe, expect, test } from 'vitest';

import { describeTimeSeries } from './chart-description.ts';

addLanguage('de', async () => ({ catalog: de }));

describe('describeTimeSeries', () => {
  afterEach(() => chooseLocale(ENGLISH));

  test("says the chart's kind, its series, the range of time of their data, and each one's values", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' });
    const series = [
      {
        name: 'AAPL',
        data: [
          [2000, 1250.5],
          [1000, 2],
        ],
      },
      { name: 'MSFT', data: [[3000, 3]] },
    ];
    expect(describeTimeSeries('bar', series)).toBe(
      'Bar chart with 2 series: AAPL, MSFT. Data ranges from 1/1/1970, 12:00:01 AM to 1/1/1970, 12:00:03 AM.' +
        ' AAPL: 2 values, from 2 to 1,250.5, the last 2.' +
        ' MSFT: 1 value, from 3 to 3, the last 3.'
    );
    expect(describeTimeSeries('bar', [])).toBe('Bar chart with no data.');
    expect(describeTimeSeries('scatter', [{ name: 'A', data: [[1000, NaN]] }])).toBe(
      'Scatter chart with 1 series: A. Data ranges from 1/1/1970, 12:00:01 AM to 1/1/1970, 12:00:01 AM. A: no values.'
    );
  });

  test('writes a chart of days as days, in any time zone', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'America/New_York' });
    const series = [
      {
        name: 'Close',
        data: [
          [Date.UTC(2026, 0, 1), 1],
          [Date.UTC(2026, 0, 2), 2],
        ],
      },
    ];
    expect(describeTimeSeries('line', series)).toBe(
      'Line chart with 1 line: Close. Data ranges from 1/1/2026 to 1/2/2026. Close: 2 values, from 1 to 2, the last 2.'
    );
  });

  test('is in the chosen language, with its times in the chosen time zone', async () => {
    await chooseLocale({ language: 'de', formats: null, timeZone: 'Asia/Tokyo' });
    const series = [
      {
        name: 'Preis',
        data: [
          [Date.UTC(2025, 9, 3, 20), 1234.5],
          [Date.UTC(2025, 9, 4, 20), 2.5],
        ],
      },
    ];
    expect(describeTimeSeries('bar', series)).toBe(
      'Balkendiagramm mit 1 Reihe: Preis. Die Daten reichen von 4.10.2025, 05:00:00 bis 5.10.2025, 05:00:00.' +
        ' Preis: 2 Werte, von 2,5 bis 1.234,5, der letzte 2,5.'
    );
    expect(describeTimeSeries('fan', [])).toBe('Fächerdiagramm ohne Daten.');
  });
});
