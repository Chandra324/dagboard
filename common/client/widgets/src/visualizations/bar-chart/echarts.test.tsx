// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and ECharts' SVG renderer read.
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  getInstanceByDom,
  init,
  type ECElementEvent,
  type EChartsCoreOption,
} from 'echarts/core';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChartLook } from '../../shared/chart-theme.ts';
import { ReportLayoutProvider } from '../../shared/report-layout.ts';
import type { LineData } from '../line-chart/echarts.tsx';
import type { BarChartVizWidgetProps } from './config.ts';
import BarChartWidget, { barChartOption, percentShares } from './echarts.tsx';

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
    name: 'ok',
    originalName: 'ok',
    data: [
      [1000, 3],
      [2000, 1],
    ],
    type: 'column',
  },
  {
    name: 'error',
    originalName: 'error',
    data: [
      [1000, 1],
      [2000, 3],
    ],
    type: 'column',
  },
];

type Option = {
  aria: { label: { description: string } };
  toolbox: { feature: { dataZoom: Record<string, unknown> } };
  xAxis: Record<string, unknown> | Record<string, unknown>[];
  yAxis: Record<string, unknown> | Record<string, unknown>[];
  series: Record<string, unknown>[];
};


// Its description's times, in US formats and UTC
beforeAll(() => chooseLocale({ ...ENGLISH, formats: 'en-US', timeZone: 'UTC' }));
afterAll(() => chooseLocale(ENGLISH));

describe('barChartOption', () => {
  it('draws each series as bars over time, from zero, with no stack unless the Config says', () => {
    const option = barChartOption(LINES, {}, LOOK) as unknown as Option;
    expect(option.xAxis).toMatchObject({ type: 'time' });
    // Titled as on a Highcharts chart, where the Config titles it none
    expect(option.yAxis).toMatchObject([
      { type: 'value', scale: false, name: 'Values' },
    ]);
    expect(option.series.map((s) => [s.type, s.name, s.data, s.stack])).toEqual(
      [
        ['bar', 'ok', LINES[0]!.data, undefined],
        ['bar', 'error', LINES[1]!.data, undefined],
      ]
    );
    expect(option.aria.label.description).toBe(
      'Bar chart with 2 series: ok, error. Data ranges from 1/1/1970, 12:00:01 AM to 1/1/1970, 12:00:02 AM.' +
        ' ok: 2 values, from 1 to 3, the last 1. error: 2 values, from 1 to 3, the last 3.'
    );
  });

  it("keeps a line's axis fitting its data, as Highcharts does", () => {
    const option = barChartOption(
      [LINES[0]!, { ...LINES[1]!, type: 'line' }].map((line, i) => ({
        ...line,
        yAxis: i,
      })),
      { yAxis: [{ title: { text: '' } }, { opposite: true }] },
      LOOK
    ) as unknown as Option;
    expect(option.yAxis).toMatchObject([{ scale: false }, { scale: true }]);
    expect(
      (option.yAxis as Record<string, unknown>[]).map((axis) => axis.name)
    ).toEqual([undefined, 'Values']);
  });

  it("stacks the bars as the Config's stacking says, by value or by percent up to 100, the first series on top", () => {
    const stacked = barChartOption(
      LINES,
      { plotOptions: { column: { stacking: 'normal' } } },
      LOOK
    ) as unknown as Option;
    expect(stacked.series.map((s) => [s.stack, s.stackOrder])).toEqual([
      ['bar', 'seriesDesc'],
      ['bar', 'seriesDesc'],
    ]);
    expect(stacked.series[0]!.data).toEqual(LINES[0]!.data);
    const percent = barChartOption(
      LINES,
      { plotOptions: { series: { stacking: 'percent' } } },
      LOOK
    ) as unknown as Option;
    expect(percent.series.map((s) => s.data)).toEqual([
      [
        [1000, 75],
        [2000, 25],
      ],
      [
        [1000, 25],
        [2000, 75],
      ],
    ]);
    expect(percent.yAxis).toMatchObject([{ max: 100 }]);
  });

  it('turns the chart for the bar chart type: time down the side, from the top, and values across', () => {
    const option = barChartOption(
      LINES,
      { yAxis: { plotLines: [{ value: 2 }] } },
      LOOK,
      'bar'
    ) as unknown as Option;
    expect(option.yAxis).toMatchObject({ type: 'time', inverse: true });
    expect(option.xAxis).toMatchObject([
      { type: 'value', position: 'bottom', name: 'Values' },
    ]);
    expect(option.series[0]).toMatchObject({
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: [
        [3, 1000],
        [1, 2000],
      ],
      markLine: { data: [{ xAxis: 2 }] },
    });
    // A drag down the time axis selects
    expect(option.toolbox.feature.dataZoom).toMatchObject({
      xAxisIndex: 'none',
      yAxisIndex: 0,
    });
  });
});

describe('percentShares', () => {
  it("gives each point its share of its type's stack at its time, its positive and negative values apart", () => {
    expect(
      percentShares(
        [
          { type: 'bar', data: [[1, 1]] },
          { type: 'bar', data: [[1, 3]] },
          { type: 'bar', data: [[1, -2]] },
          { type: 'line', data: [[1, 5]] },
          { type: 'bar', data: [[1, 9]] },
        ],
        ['percent', 'percent', 'percent', 'percent', undefined]
      )
    ).toEqual([[[1, 25]], [[1, 75]], [[1, -100]], [[1, 100]], [[1, 9]]]);
  });
});

describe('stacked bars', () => {
  const HOUR = 3_600_000;
  // INFO has 10 at hours 0, 1 and 2, and ERROR 1 at hours 1 and 2 only
  const UNEVEN: LineData[] = [
    {
      name: 'INFO',
      originalName: 'INFO',
      data: [0, 1, 2].map((hour) => [hour * HOUR, 10]),
      type: 'column',
    },
    {
      name: 'ERROR',
      originalName: 'ERROR',
      data: [1, 2].map((hour) => [hour * HOUR, 1]),
      type: 'column',
    },
  ];
  const config = (stacking: string) => ({
    plotOptions: { column: { stacking } },
  });

  // Each series' bars as ECharts stacks them: where each starts and ends, rounded
  function stacked(option: EChartsCoreOption): [number, number][][] {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const chart = init(null, null, {
      renderer: 'svg',
      ssr: true,
      width: 600,
      height: 400,
    });
    chart.setOption(option);
    type Data = {
      count(): number;
      get(dimension: string, index: number): number;
      getCalculationInfo(key: string): string;
    };
    const model = (
      chart as unknown as {
        getModel(): { getSeries(): { getData(): Data }[] };
      }
    ).getModel();
    const round = (value: number) =>
      isNaN(value) ? 0 : Math.round(value * 100) / 100;
    const bars = model.getSeries().map((series) => {
      const data = series.getData();
      const top = data.getCalculationInfo('stackResultDimension');
      const base = data.getCalculationInfo('stackedOverDimension');
      return Array.from(
        { length: data.count() },
        (_, index): [number, number] => [
          round(data.get(base, index)),
          round(data.get(top, index)),
        ]
      );
    });
    chart.dispose();
    vi.restoreAllMocks();
    return bars;
  }

  it('gives each series of a stack a point at each of its times, empty where it has none', () => {
    const option = barChartOption(
      UNEVEN,
      config('normal'),
      LOOK
    ) as unknown as Option;
    expect(option.series.map((s) => s.data)).toEqual([
      [
        [0, 10],
        [HOUR, 10],
        [2 * HOUR, 10],
      ],
      [
        [0, null],
        [HOUR, 1],
        [2 * HOUR, 1],
      ],
    ]);
  });

  it('stacks the bars by their times, by value and by percent', () => {
    // INFO alone at hour 0, and on ERROR at hours 1 and 2
    expect(stacked(barChartOption(UNEVEN, config('normal'), LOOK))).toEqual([
      [
        [0, 10],
        [1, 11],
        [1, 11],
      ],
      [
        [0, 0],
        [0, 1],
        [0, 1],
      ],
    ]);
    expect(stacked(barChartOption(UNEVEN, config('percent'), LOOK))).toEqual([
      [
        [0, 100],
        [9.09, 100],
        [9.09, 100],
      ],
      [
        [0, 0],
        [0, 9.09],
        [0, 9.09],
      ],
    ]);
  });

  it('stacks them by their times for the bar chart type too', () => {
    const turned = UNEVEN.map((line) => ({ ...line, type: 'bar' }));
    const option = barChartOption(
      turned,
      { plotOptions: { bar: { stacking: 'normal' } } },
      LOOK,
      'bar'
    );
    expect((option as unknown as Option).series[1]!.data).toEqual([
      [null, 0],
      [1, HOUR],
      [1, 2 * HOUR],
    ]);
    expect(stacked(option)[0]).toEqual([
      [0, 10],
      [1, 11],
      [1, 11],
    ]);
  });
});

describe('the Bar Chart on ECharts', () => {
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
      values: ['ok', 'ok', 'error', 'error'],
    },
    { name: '', type: 'float', values: [3, 1, 1, 3] },
  ] as TableType;

  const render = (
    onWidgetUpdate: BarChartVizWidgetProps['onWidgetUpdate'],
    series = SERIES,
    config = '{}'
  ) =>
    act(() =>
      root.render(
        <MantineProvider>
          <ReportLayoutProvider value>
            <BarChartWidget
              label=""
              disabled={false}
              required={false}
              inputs={{ '': series }}
              settings={
                {
                  Config: config,
                  CSS: '',
                  ChartType: 'column',
                  'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
                  'Legend Format': '{symbol}{.field}',
                } as BarChartVizWidgetProps['settings']
              }
              outputs={{} as BarChartVizWidgetProps['outputs']}
              onWidgetUpdate={onWidgetUpdate}
            />
          </ReportLayoutProvider>
        </MantineProvider>
      )
    );
  const chart = () =>
    getInstanceByDom(
      container.querySelector('[_echarts_instance_]') as HTMLElement
    )!;
  // The times and ids of a series an output sends
  const rows = (table: TableType) =>
    table[0]!.values.map((time, row) => [
      (time as Date).getTime(),
      table[1]!.values[row],
    ]);

  it('draws its bars as SVG in a report, with a button for each series in its legend', () => {
    render(() => {});
    expect(container.querySelector('[_echarts_instance_] svg')).not.toBeNull();
    expect(
      [...container.querySelectorAll('button')].map((button) =>
        button.getAttribute('aria-label')
      )
    ).toEqual(['Show ok', 'Show error']);
  });

  it('sends the range a drag selects, and an empty one once the zoom goes back to the whole range', () => {
    const update = vi.fn();
    render(update);
    act(() =>
      chart().trigger('datazoom', {
        batch: [{ startValue: 1500, endValue: 2500 }],
      })
    );
    expect(rows(update.mock.lastCall![0]['Selected Range'])).toEqual([
      [2000, 'ok'],
      [2000, 'error'],
    ]);
    act(() => chart().trigger('datazoom', { batch: [{ start: 0, end: 100 }] }));
    expect(rows(update.mock.lastCall![0]['Selected Range'])).toEqual([]);
  });

  it("sends a clicked bar's time, its series' point there, and every series' point there", () => {
    const update = vi.fn();
    render(update);
    act(() =>
      chart().trigger('click', {
        componentType: 'series',
        seriesIndex: 1,
        dataIndex: 0,
      } as ECElementEvent)
    );
    const outputs = update.mock.lastCall![0];
    expect(outputs['Selected Timestamp']).toEqual(new Date(1000));
    expect(rows(outputs['Selected Point'])).toEqual([[1000, 'error']]);
    expect(rows(outputs['Selection at Timestamp'])).toEqual([
      [1000, 'ok'],
      [1000, 'error'],
    ]);
  });

  it("sends a stacked bar's own time where its series misses one of the stack's times", () => {
    const update = vi.fn();
    // ok at 1000 and 2000, error at 2000 only
    const uneven = [
      {
        name: 'timestamp',
        type: 'datetime',
        isIndex: true,
        values: [new Date(1000), new Date(2000), new Date(2000)],
      },
      {
        name: 'id',
        type: 'str',
        isIndex: true,
        values: ['ok', 'ok', 'error'],
      },
      { name: '', type: 'float', values: [3, 1, 2] },
    ] as TableType;
    render(
      update,
      uneven,
      JSON.stringify({ plotOptions: { column: { stacking: 'normal' } } })
    );
    const click = (dataIndex: number) =>
      act(() =>
        chart().trigger('click', {
          componentType: 'series',
          seriesIndex: 1,
          dataIndex,
        } as ECElementEvent)
      );
    // error's first point is the stack's time 1000, where it has no bar
    click(0);
    expect(update).not.toHaveBeenCalled();
    click(1);
    const outputs = update.mock.lastCall![0];
    expect(outputs['Selected Timestamp']).toEqual(new Date(2000));
    expect(rows(outputs['Selected Point'])).toEqual([[2000, 'error']]);
  });
});
