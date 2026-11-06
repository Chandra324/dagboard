// @vitest-environment jsdom
// The Line Chart's time axis labels and tooltips, in a time zone that isn't UTC. Their own file,
// since it sets the time zone for all of it.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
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

describe("the Line Chart's time axis, in New York", () => {
  const zone = process.env.TZ;
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });

  afterAll(() => {
    process.env.TZ = zone;
  });

  beforeEach(() => {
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

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  // A line of a value at each of the times, drawn as SVG, as in a report. Its values, from 100, keep
  // its y axis's labels from reading as a day's
  const chart = (times: number[]) => (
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
            onWidgetUpdate={() => {}}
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

  it('runs in a time zone behind UTC', () => {
    expect(new Date(Date.UTC(2026, 5, 3)).getTimezoneOffset()).toBe(240);
  });

  it("names a day's ticks with the day and month, each day its own, not the evening before", () => {
    // A value each midnight UTC, a day each, from Tuesday 2 June 2026 to Monday 8 June: in New
    // York's time, 8 pm the evening before, which would put each on the day before
    const days = [...Array(7).keys()].map((i) => Date.UTC(2026, 5, 2 + i));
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
    expect(labels).not.toContain('1 Jun');
    expect(labels).not.toContain('3');
  });

  it("writes a day's tooltip as the day alone", () => {
    const days = [...Array(7).keys()].map((i) => Date.UTC(2026, 5, 2 + i));
    act(() => root.render(chart(days)));
    const instance = getInstanceByDom(
      container.querySelector<HTMLElement>('[_echarts_instance_]')!
    )!;
    act(() =>
      instance.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: 1 })
    );
    const tooltip = container.querySelector('.echarts-tooltip')?.textContent;
    expect(tooltip).toMatch(/^2026-06-03A101$/);
  });

  it('writes the time of a time within a day, in the viewer\'s time zone', () => {
    // 2 pm UTC: 10 am in New York
    const times = [0, 1, 2].map((i) => Date.UTC(2026, 5, 2 + i, 14));
    act(() => root.render(chart(times)));
    const instance = getInstanceByDom(
      container.querySelector<HTMLElement>('[_echarts_instance_]')!
    )!;
    act(() =>
      instance.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: 1 })
    );
    const tooltip = container.querySelector('.echarts-tooltip')?.textContent;
    expect(tooltip).toMatch(/^2026-06-03 10:00:00A101$/);
  });

  it("names a month's first day with its month too, among days", () => {
    // From 29 May to 4 June
    const days = [...Array(7).keys()].map((i) => Date.UTC(2026, 4, 29 + i));
    act(() => root.render(chart(days)));
    const labels = texts();
    expect(labels).toEqual(
      expect.arrayContaining(['30 May', '31 May', '1 Jun', '2 Jun'])
    );
    expect(labels).not.toContain('Jun');
  });

  it("names a month's ticks with the month alone", () => {
    // The first of each month UTC, from January 2026 to December
    const months = [...Array(12).keys()].map((i) => Date.UTC(2026, i, 1));
    act(() => root.render(chart(months)));
    const labels = texts();
    expect(labels).toEqual(expect.arrayContaining(['Mar', 'Jun', 'Sep']));
    expect(labels).not.toContain('1 Jun');
  });

  it("shows the time at an hour's ticks, and the day at midnight, in the viewer's time zone", () => {
    // Each hour from 2 am UTC on 4 June to 2 pm: 10 pm on 3 June to 10 am in New York, so its one
    // midnight is New York's
    const hours = [...Array(13).keys()].map(
      (i) => Date.UTC(2026, 5, 4, 2) + i * HOUR
    );
    act(() => root.render(chart(hours)));
    const labels = texts();
    expect(labels).toContain('4 Jun');
    expect(labels).toEqual(expect.arrayContaining(['02:00', '04:00', '06:00']));
    expect(labels).not.toContain('3 Jun');
  });
});
