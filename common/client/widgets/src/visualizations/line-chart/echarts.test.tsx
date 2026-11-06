// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and ECharts' SVG renderer read.
import { act } from 'react';
import { DEFAULT_THEME, MantineProvider } from '@mantine/core';
import de from '@microquant/model/core/i18n/catalogs/de.json';
import { addLanguage, chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ChartThemeProvider,
  type ChartLook,
} from '../../shared/chart-theme.ts';
import { ReportLayoutProvider } from '../../shared/report-layout.ts';
import type { LineChartVizWidgetProps } from './config.ts';
import LineChartWidget, {
  describeLines,
  lineChartOption,
  MARKER_POINTS,
  type LineData,
} from './echarts.tsx';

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

const LINES: LineData[] = [
  {
    name: 'AAPL',
    originalName: 'AAPL',
    data: [
      [1000, 1],
      [2000, 2],
    ],
    type: 'line',
  },
  {
    name: 'MSFT',
    originalName: 'MSFT',
    data: [
      [1000, 3],
      [2000, 4],
    ],
    type: 'area',
  },
];

type Option = {
  toolbox: Record<string, unknown>;
  xAxis: { type: string };
  yAxis: Record<string, unknown>[];
  series: Record<string, unknown>[];
  color: string[];
};

describe('lineChartOption', () => {
  it('draws each line on a time axis, with an area for an area, in the colors of the theme', () => {
    const option = lineChartOption(LINES, {}, LOOK) as unknown as Option;
    expect(option.xAxis.type).toBe('time');
    // The theme gives the palette (chart-theme.ts)
    expect(option.color).toBeUndefined();
    expect(option.yAxis).toHaveLength(1);
    expect(option.series.map((s) => [s.name, s.data, s.yAxisIndex])).toEqual([
      ['AAPL', LINES[0]!.data, 0],
      ['MSFT', LINES[1]!.data, 0],
    ]);
    expect(option.series[0]!.areaStyle).toBeUndefined();
    expect(option.series[1]!.areaStyle).toMatchObject({ origin: 'start' });
    // A drag selects a range, with no toolbox icons: EChart's Reset zoom goes back, in their place
    expect(option.toolbox).toMatchObject({
      itemSize: 0,
      feature: { dataZoom: { yAxisIndex: 'none' } },
    });
  });

  it("takes the Config's y axis: its title, bounds, scale and plot lines", () => {
    const option = lineChartOption(
      LINES,
      {
        yAxis: {
          type: 'logarithmic',
          title: { text: 'Units' },
          min: 0,
          max: 100,
          plotLines: [{ value: 30, dashStyle: 'Dash' }],
        },
      },
      LOOK
    ) as unknown as Option;
    expect(option.yAxis[0]).toMatchObject({
      type: 'log',
      name: 'Units',
      min: 0,
      max: 100,
    });
    // On the first line only, so they're drawn once
    expect(option.series[0]!.markLine).toMatchObject({
      data: [{ yAxis: 30, lineStyle: { type: 'dashed' } }],
    });
    expect(option.series[1]!.markLine).toBeUndefined();
  });

  it('gives each line its own y axis when the Config has one for each', () => {
    const option = lineChartOption(
      LINES.map((line, i) => ({ ...line, yAxis: i })),
      {
        yAxis: [
          { title: { text: 'A' } },
          { title: { text: 'B' }, opposite: true },
        ],
      },
      LOOK
    ) as unknown as Option;
    expect(option.yAxis.map((axis) => [axis.name, axis.position])).toEqual([
      ['A', 'left'],
      ['B', 'right'],
    ]);
    expect(option.series.map((s) => s.yAxisIndex)).toEqual([0, 1]);
  });

  it("draws each series as the Config's type, color, dashes, width and markers say", () => {
    const typed = (type: string) => ({ ...LINES[0]!, type });
    const option = lineChartOption(
      ['column', 'scatter', 'spline', 'areaspline', 'line'].map(typed),
      {
        series: [
          { color: '#ff0000' },
          { marker: { radius: 2, symbol: 'triangle-down' } },
          { dashStyle: 'Dash', lineWidth: 1 },
          {},
          { marker: { enabled: false } },
        ],
      },
      LOOK
    ) as unknown as Option;
    const [column, scatter, spline, areaspline, line] = option.series;
    expect(column).toMatchObject({
      type: 'bar',
      itemStyle: { color: '#ff0000' },
    });
    expect(scatter).toMatchObject({
      type: 'scatter',
      symbol: 'triangle',
      symbolRotate: 180,
      symbolSize: 4,
    });
    expect(spline).toMatchObject({
      type: 'line',
      smooth: true,
      lineStyle: { type: 'dashed', width: 1 },
    });
    expect(areaspline).toMatchObject({
      smooth: true,
      areaStyle: { origin: 'start' },
    });
    expect(line).toMatchObject({ smooth: false, showSymbol: false });
  });

  it('shows the markers of a line of few points, as Highcharts does, unless the Config says', () => {
    const points = (count: number): LineData => ({
      ...LINES[0]!,
      data: Array.from({ length: count }, (_, i) => [i * 1000, i]),
    });
    const shown = (lines: LineData[], config: unknown) =>
      (lineChartOption(lines, config, LOOK) as unknown as Option).series.map(
        (s) => s.showSymbol
      );
    expect(shown([points(12), points(MARKER_POINTS + 1)], {})).toEqual([
      true,
      false,
    ]);
    expect(
      shown([points(12)], {
        plotOptions: { line: { marker: { enabled: false } } },
      })
    ).toEqual([false]);
    expect(
      shown([points(500)], {
        plotOptions: { series: { marker: { enabled: true } } },
      })
    ).toEqual([true]);
  });

  it("draws the area chart type's lines without a stroke, unless a series sets its width", () => {
    const option = lineChartOption(
      LINES,
      { series: [{}, { lineWidth: 3 }] },
      LOOK,
      'area'
    ) as unknown as Option;
    expect(option.series.map((s) => s.lineStyle)).toEqual([
      { width: 0, type: 'solid' },
      { width: 3, type: 'solid' },
    ]);
  });

  it("labels the y axis in the Config's format", () => {
    const option = lineChartOption(
      LINES,
      { yAxis: { labels: { format: '{value:.1f}%' } } },
      LOOK
    ) as unknown as Option;
    const { formatter } = option.yAxis[0]!.axisLabel as {
      formatter: (value: number) => string;
    };
    expect(formatter(12.34)).toBe('12.3%');
    const plain = lineChartOption(LINES, {}, LOOK) as unknown as Option;
    expect(
      (
        plain.yAxis[0]!.axisLabel as { formatter: (v: number) => string }
      ).formatter(12000)
    ).toBe('12K');
  });
});

addLanguage('de', async () => ({ catalog: de }));

describe('describeLines', () => {
  afterEach(() => chooseLocale(ENGLISH));

  it('is in the chosen language, with its times in the chosen time zone', async () => {
    await chooseLocale({ language: 'de', formats: null, timeZone: 'Asia/Tokyo' });
    expect(describeLines(LINES)).toBe(
      'Liniendiagramm mit 2 Linien: AAPL, MSFT. Die Daten reichen von 1.1.1970, 09:00:01 bis 1.1.1970, 09:00:02.' +
        ' AAPL: 2 Werte, von 1 bis 2, der letzte 2. MSFT: 2 Werte, von 3 bis 4, der letzte 4.'
    );
    expect(describeLines([])).toBe('Liniendiagramm ohne Daten.');
  });

  it("says the lines and the range of time of their data, as Highcharts' description did, then each line's values", async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' });
    expect(describeLines(LINES)).toBe(
      'Line chart with 2 lines: AAPL, MSFT. Data ranges from 1/1/1970, 12:00:01 AM to 1/1/1970, 12:00:02 AM.' +
        ' AAPL: 2 values, from 1 to 2, the last 2. MSFT: 2 values, from 3 to 4, the last 4.'
    );
    expect(describeLines([])).toBe('Line chart with no data.');
    expect(
      describeLines([
        {
          ...LINES[0]!,
          data: [
            [1000, NaN],
            [2000, 0.123456789],
            [3000, -0.5],
          ],
        },
        { ...LINES[1]!, data: [[1000, NaN]] },
      ])
    ).toContain(
      'AAPL: 2 values, from -0.5 to 0.123457, the last -0.5. MSFT: no values.'
    );
    expect(
      (lineChartOption(LINES.slice(0, 1), {}, LOOK) as { aria: unknown }).aria
    ).toEqual({
      enabled: true,
      label: {
        description:
          'Line chart with 1 line: AAPL. Data ranges from 1/1/1970, 12:00:01 AM to 1/1/1970, 12:00:02 AM. AAPL: 2 values, from 1 to 2, the last 2.',
      },
    });
  });
});

describe('the Line Chart on ECharts', () => {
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
      values: [new Date(1000), new Date(2000), new Date(1000), new Date(2000)],
    },
    {
      name: 'id',
      type: 'str',
      isIndex: true,
      values: ['AAPL', 'AAPL', 'MSFT', 'MSFT'],
    },
    { name: '', type: 'float', values: [1, 2, 3, 4] },
  ] as TableType;

  // The chart in the app's appearance, in a report or on screen, in a color scheme
  const chart = (inReport: boolean, colorScheme?: 'light' | 'dark') => (
    <MantineProvider forceColorScheme={colorScheme}>
      <ChartThemeProvider
        value={{
          withColorAxis: { colors: ['#123456', '#654321'] },
          withoutColorAxis: { colors: ['#123456', '#654321'] },
        }}
      >
        <ReportLayoutProvider value={inReport}>
          <LineChartWidget
            label=""
            disabled={false}
            required={false}
            inputs={{ '': SERIES }}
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

  // The chart's own drawing, without its legend's symbols
  const drawing = () => container.querySelector('[_echarts_instance_] svg');

  it("draws its lines as SVG in a report, in the appearance's colors, with a button for each in its legend", () => {
    act(() => root.render(chart(true)));
    const svg = drawing();
    expect(svg).not.toBeNull();
    const strokes = [...svg!.querySelectorAll('path')].map((path) =>
      path.getAttribute('stroke')
    );
    expect(strokes).toContain('#123456');
    expect(strokes).toContain('#654321');
    expect(
      [...container.querySelectorAll('button')].map((button) => [
        button.getAttribute('aria-label'),
        button.querySelector('line')!.getAttribute('stroke'),
      ])
    ).toEqual([
      ['Show AAPL', '#123456'],
      ['Show MSFT', '#654321'],
    ]);
  });

  it('draws on a canvas on screen, and again as SVG once the dagboard prints', () => {
    // A 2D context whose drawing does nothing, and whose text is 10 px wide
    const context = (): unknown => {
      const set: Record<PropertyKey, unknown> = {};
      return new Proxy(set, {
        get: (_, name) =>
          name in set
            ? set[name]
            : name == 'measureText'
              ? () => ({ width: 10 })
              : name == 'createLinearGradient'
                ? () => ({ addColorStop: () => {} })
                : () => {},
        set: (_, name, value) => {
          set[name] = value;
          return true;
        },
      });
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      context as HTMLCanvasElement['getContext']
    );
    act(() => root.render(chart(false)));
    expect(container.querySelector('canvas')).not.toBeNull();
    expect(drawing()).toBeNull();
    act(() => root.render(chart(true)));
    expect(container.querySelector('canvas')).toBeNull();
    expect(drawing()).not.toBeNull();
  });

  it("draws on the card's background in the dark color scheme", () => {
    act(() => root.render(chart(true, 'dark')));
    const fills = [...container.querySelectorAll('svg rect')].map((rect) =>
      rect.getAttribute('fill')
    );
    expect(fills).toContain(DEFAULT_THEME.colors.dark[6]);
  });
});
