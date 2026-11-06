// @vitest-environment jsdom
// The Line Chart in the time zone chosen in Settings → Language, with the browser in
// another: its time axis reads in the chosen one, and a drag sends the same instants whatever it
// is. Its own file, since it sets the process's time zone for all of it.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { getInstanceByDom } from 'echarts/core';
import { createRoot, type Root } from 'react-dom/client';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { ChartThemeProvider } from '../../shared/chart-theme.ts';
import { ReportLayoutProvider } from '../../shared/report-layout.ts';
import type { LineChartVizWidgetProps } from './config.ts';
import LineChartWidget from './echarts.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 3600_000;

describe('the Line Chart in Tokyo, with the browser in New York', () => {
  const zone = process.env.TZ;
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });

  afterAll(() => {
    process.env.TZ = zone;
  });

  beforeEach(async () => {
    await chooseLocale({ ...ENGLISH, timeZone: 'Asia/Tokyo' });
    window.matchMedia = vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    // ECharts draws at its container's size, which jsdom's would leave none of, and measures text
    // on a canvas, which jsdom hasn't, so it estimates
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    await chooseLocale(ENGLISH);
  });

  // A line of a value at each of the times, drawn as SVG, as in a report. Its values, from 100, keep
  // its y axis's labels from reading as a day's
  const chart = (
    times: number[],
    onWidgetUpdate: LineChartVizWidgetProps['onWidgetUpdate'] = () => {}
  ) => (
    <MantineProvider>
      <ChartThemeProvider value={{ withColorAxis: {}, withoutColorAxis: {} }}>
        <ReportLayoutProvider value={true}>
          <LineChartWidget
            label=""
            disabled={false}
            required={false}
            inputs={{
              '': [
                {
                  name: 'timestamp',
                  type: 'datetime',
                  isIndex: true,
                  values: times.map((time) => new Date(time)),
                },
                {
                  name: 'id',
                  type: 'str',
                  isIndex: true,
                  values: times.map(() => 'A'),
                },
                {
                  name: '',
                  type: 'float',
                  values: times.map((_, i) => 100 + i),
                },
              ] as TableType,
            }}
            settings={
              {
                Config: '{}',
                CSS: '',
                ChartType: 'line',
                'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
                'Legend Format': '{symbol}{.field}',
              } as LineChartVizWidgetProps['settings']
            }
            outputs={{} as LineChartVizWidgetProps['outputs']}
            onWidgetUpdate={onWidgetUpdate}
          />
        </ReportLayoutProvider>
      </ChartThemeProvider>
    </MantineProvider>
  );

  // The texts of the chart's drawing, its axes' labels among them
  const texts = () =>
    [...container.querySelectorAll('[_echarts_instance_] svg text')].map(
      (text) => text.textContent
    );

  // Each hour from noon UTC on 4 June to midnight: 9 pm on 4 June to 9 am on 5 June in Tokyo, and
  // 8 am to 8 pm on 4 June in New York
  const hours = [...Array(13).keys()].map(
    (i) => Date.UTC(2026, 5, 4, 12) + i * HOUR
  );

  it("shows the times and the day at midnight in the chosen time zone, not the browser's", () => {
    act(() => root.render(chart(hours)));
    const labels = texts();
    // Tokyo's midnight, which New York's day doesn't reach
    expect(labels).toContain('5 Jun');
    expect(labels).toEqual(expect.arrayContaining(['02:00', '04:00', '06:00']));
    expect(labels).not.toContain('4 Jun');
    expect(labels).not.toContain('10:00');
  });

  it("names a day's ticks with the chosen time zone's days", () => {
    // A value each day at 6 pm UTC, from 2 June to 8 June: 3 am the next day in Tokyo, so the
    // ticks, at Tokyo's midnights, run from 4 June to 9 June, where New York's ran to 8 June
    const times = [...Array(7).keys()].map((i) => Date.UTC(2026, 5, 2 + i, 18));
    act(() => root.render(chart(times)));
    const labels = texts();
    expect(labels).toEqual(
      expect.arrayContaining([
        '4 Jun',
        '5 Jun',
        '6 Jun',
        '7 Jun',
        '8 Jun',
        '9 Jun',
      ])
    );
    expect(labels).not.toContain('2 Jun');
  });

  // A value each midnight UTC, a day each, from 2 June to 8 June
  const days = [...Array(7).keys()].map((i) => Date.UTC(2026, 5, 2 + i));

  it('keeps each day of a series of days its own day, in any time zone', () => {
    act(() => root.render(chart(days)));
    const labels = texts();
    expect(labels).toEqual(
      expect.arrayContaining([
        '2 Jun',
        '3 Jun',
        '4 Jun',
        '5 Jun',
        '6 Jun',
        '7 Jun',
        '8 Jun',
      ])
    );
    expect(labels).not.toContain('09:00');
  });

  it('sends the days a drag across a series of days selects', () => {
    const onWidgetUpdate = vi.fn();
    act(() => root.render(chart(days, onWidgetUpdate)));
    const instance = getInstanceByDom(
      container.querySelector<HTMLElement>('[_echarts_instance_]')!
    )!;
    // A drag from 3 June to 5 June, as the axis shows them
    act(() =>
      instance.dispatchAction({
        type: 'dataZoom',
        batch: [
          {
            startValue: Date.UTC(2026, 5, 3),
            endValue: Date.UTC(2026, 5, 5),
          },
        ],
      })
    );
    const range = onWidgetUpdate.mock.lastCall![0][
      'Selected Range'
    ] as TableType;
    expect(range[0]!.values).toEqual(
      [3, 4, 5].map((day) => new Date(Date.UTC(2026, 5, day)))
    );
  });

  it('sends the instants a drag selects, from the times the axis shows', () => {
    const onWidgetUpdate = vi.fn();
    act(() => root.render(chart(hours, onWidgetUpdate)));
    const instance = getInstanceByDom(
      container.querySelector<HTMLElement>('[_echarts_instance_]')!
    )!;
    // A drag from midnight to 6 am on 5 June, as the axis shows them: 3 pm to 9 pm on 4 June UTC
    act(() =>
      instance.dispatchAction({
        type: 'dataZoom',
        batch: [
          {
            startValue: Date.UTC(2026, 5, 5, 0),
            endValue: Date.UTC(2026, 5, 5, 6),
          },
        ],
      })
    );
    const range = onWidgetUpdate.mock.lastCall![0][
      'Selected Range'
    ] as TableType;
    expect(range[0]!.values).toEqual(
      [15, 16, 17, 18, 19, 20, 21].map(
        (hour) => new Date(Date.UTC(2026, 5, 4, hour))
      )
    );
  });

  it('draws again in the browser\'s time zone once the choice goes back to "Automatic"', async () => {
    act(() => root.render(chart(hours)));
    expect(texts()).toContain('5 Jun');
    await act(() => chooseLocale(ENGLISH));
    const labels = texts();
    expect(labels).not.toContain('5 Jun');
    expect(labels).toEqual(expect.arrayContaining(['10:00', '12:00']));
  });
});
