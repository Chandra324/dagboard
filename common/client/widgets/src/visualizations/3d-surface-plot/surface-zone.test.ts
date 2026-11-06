// The 3D Surface Plot's axis values and number separators in the time zone and formats chosen in
// Settings → Language, with the browser in New York, west of UTC, where Plotly would show a day's
// UTC midnight as 19:00 the day before. Its own file, since it sets the process's time zone for
// all of it.
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { plotSeparators, surfaceGrid } from './surface-grid.ts';

// Three days, each at midnight in UTC, and three times on 5 Jan 2026 in UTC
const DAYS = [5, 6, 7].map((d) => new Date(Date.UTC(2026, 0, d)));
const TIMES = [0, 15, 23].map((h) => new Date(Date.UTC(2026, 0, 5, h, 30)));

// A series with x of `type`, from `xs`, and the same y for each
function series(type: string, xs: Date[]): AnyColumnType[] {
  return [
    { name: 'x', type, isIndex: true, values: xs },
    { name: 'y', type: 'int', isIndex: true, values: xs.map(() => 0) },
    { name: 'z', type: 'float', values: xs.map((_, i) => i) },
  ] as AnyColumnType[];
}

describe('the 3D Surface Plot in the chosen time zone, with the browser in New York', () => {
  const zone = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });

  afterAll(() => {
    process.env.TZ = zone;
  });

  afterEach(async () => {
    await chooseLocale(ENGLISH);
  });

  it.each([null, 'America/New_York', 'Asia/Tokyo'])(
    'gives a date column its days as they are, with the time zone %s',
    async (timeZone) => {
      await chooseLocale({ ...ENGLISH, timeZone });

      const { x } = surfaceGrid(series('date', DAYS), 'x', 'y');

      expect(x).toEqual(['2026-01-05', '2026-01-06', '2026-01-07']);
    }
  );

  it.each([
    [
      null,
      [
        '2026-01-04 19:30:00.000',
        '2026-01-05 10:30:00.000',
        '2026-01-05 18:30:00.000',
      ],
    ],
    [
      'Asia/Tokyo',
      [
        '2026-01-05 09:30:00.000',
        '2026-01-06 00:30:00.000',
        '2026-01-06 08:30:00.000',
      ],
    ],
    [
      'UTC',
      [
        '2026-01-05 00:30:00.000',
        '2026-01-05 15:30:00.000',
        '2026-01-05 23:30:00.000',
      ],
    ],
  ])(
    'gives a datetime column its wall-clock times, with the time zone %s',
    async (timeZone, shown) => {
      await chooseLocale({ ...ENGLISH, timeZone });

      const { x } = surfaceGrid(series('datetime', TIMES), 'x', 'y');

      expect(x).toEqual(shown);
    }
  );
});

describe("the 3D Surface Plot's number separators", () => {
  afterEach(async () => {
    await chooseLocale(ENGLISH);
  });

  it("keeps Plotly's own in English's formats", () => {
    expect(plotSeparators()).toBeUndefined();
  });

  it.each([
    ['de-DE', ',.'],
    ['en-US', '.,'],
  ])('follows the %s format', async (formats, separators) => {
    await chooseLocale({ ...ENGLISH, formats });

    expect(plotSeparators()).toBe(separators);
  });
});
