// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and ECharts' SVG renderer read.
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { getInstanceByDom } from 'echarts/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChartLook } from '../../shared/chart-theme.ts';
import { ReportLayoutProvider } from '../../shared/report-layout.ts';
import type { LineData } from '../line-chart/echarts.tsx';
import type { ScatterChartVizWidgetProps } from './config.ts';
import ScatterChartWidget, { scatterChartOption } from './echarts.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const LOOK: ChartLook = {
  colors: ['#111111', '#222222'],
  colorAxis: ['#ffffff', '#000000'],
  candles: { up: 'green', upLine: 'green', down: 'red', downLine: 'red' },
  background: '#ffffff',
  text: '#2e2e2e',
  lines: '#dee2e6',
  tooltip: { background: '#ffffff', border: '#dee2e6' },
  fontFamily: 'Geist',
  fontSize: 16,
  animation: true,
  renderer: 'canvas',
};

const POINTS = [
  [1000, 1],
  [2000, 3],
];
const LINES: LineData[] = [
  {
    name: 'AAPL',
    originalName: 'AAPL',
    type: 'line',
    data: [
      [1000, 1],
      [2000, 3],
    ],
  },
  { name: 'AAPL', originalName: 'AAPL', type: 'scatter', data: POINTS },
];

type Option = {
  aria: { label: { description: string } };
  yAxis: Record<string, unknown>[];
  series: Record<string, unknown>[];
};


// Its description's times, in US formats and UTC
beforeAll(() => chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' }));
afterAll(() => chooseLocale(ENGLISH));

describe('scatterChartOption', () => {
  it('draws the points as markers and their trend line with none, which takes no clicks or tooltips', () => {
    const option = scatterChartOption(LINES, {}, LOOK) as unknown as Option;
    const [trend, points] = option.series;
    expect(trend).toMatchObject({
      type: 'line',
      name: 'AAPL',
      showSymbol: false,
      silent: true,
      tooltip: { show: false },
    });
    // Highcharts' second marker, a diamond, as it gives them in turn
    expect(points).toMatchObject({
      type: 'scatter',
      name: 'AAPL',
      data: POINTS,
      symbolSize: 8,
      symbol: 'diamond',
    });
    expect(option.yAxis).toMatchObject([{ name: 'Values' }]);
    expect(option.aria.label.description).toBe(
      'Scatter chart with 1 series: AAPL. Data ranges from 1/1/1970, 12:00:01 AM to 1/1/1970, 12:00:02 AM. AAPL: 2 values, from 1 to 3, the last 3.'
    );
  });

  it("gives a trend line markers where the Config's series does", () => {
    const option = scatterChartOption(
      LINES,
      { series: [{ marker: { enabled: true } }] },
      LOOK
    ) as unknown as Option;
    expect(option.series[0]!.showSymbol).toBe(true);
  });

  it("keeps the markers and the axis title the Config's series and axis give", () => {
    const option = scatterChartOption(
      LINES,
      {
        series: [{}, { marker: { symbol: 'square' } }],
        yAxis: { title: { text: '' } },
      },
      LOOK
    ) as unknown as Option;
    expect(option.series[1]!.symbol).toBe('rect');
    expect(option.yAxis[0]!.name).toBeUndefined();
  });
});

describe('the Scatter Chart on ECharts', () => {
  let container: HTMLDivElement;
  let root: Root;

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
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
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

  const SERIES: TableType = [
    {
      name: 'timestamp',
      type: 'datetime',
      isIndex: true,
      values: [new Date(1000), new Date(2000), new Date(3000)],
    },
    { name: 'id', type: 'str', isIndex: true, values: ['A', 'A', 'A'] },
    { name: '', type: 'float', values: [1, 3, 2] },
  ] as TableType;

  it('draws its points as SVG in a report, and sends the points of the range a drag selects, and none once it goes back to the whole range', () => {
    const update = vi.fn();
    act(() =>
      root.render(
        <MantineProvider>
          <ReportLayoutProvider value>
            <ScatterChartWidget
              label=""
              disabled={false}
              required={false}
              inputs={{ '': SERIES }}
              settings={
                {
                  Config: '{}',
                  CSS: '',
                  'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
                  'Legend Format': '{symbol}{.field}',
                } as ScatterChartVizWidgetProps['settings']
              }
              outputs={{} as ScatterChartVizWidgetProps['outputs']}
              onWidgetUpdate={update}
            />
          </ReportLayoutProvider>
        </MantineProvider>
      )
    );
    expect(container.querySelector('[_echarts_instance_] svg')).not.toBeNull();
    // The points and their trend line share a name, and a button
    expect(
      [...container.querySelectorAll('button')].map((button) =>
        button.getAttribute('aria-label')
      )
    ).toEqual(['Show A']);
    const chart = getInstanceByDom(
      container.querySelector('[_echarts_instance_]') as HTMLElement
    )!;
    const times = () =>
      (
        update.mock.lastCall![0]['Selection at Timestamp'] as TableType
      )[0]!.values.map((time) => (time as Date).getTime());
    act(() =>
      chart.trigger('datazoom', {
        batch: [{ startValue: 1500, endValue: 3000 }],
      })
    );
    expect(times()).toEqual([2000, 3000]);
    act(() => chart.trigger('datazoom', { batch: [{ start: 0, end: 100 }] }));
    expect(times()).toEqual([]);
  });
});
