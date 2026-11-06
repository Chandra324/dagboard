import { describe, expect, test } from 'vitest';

import {
  axisTitleOf,
  colorAxisOf,
  dataLabelsOf,
  formatValue,
  legendEnabledOf,
  markersOf,
  seriesOf,
  stackedPanes,
  stackingOf,
  stopsOf,
  yAxesOf,
} from './highcharts-config.ts';

describe('yAxesOf', () => {
  test('reads an axis, or each of several, as the samples set them', () => {
    expect(
      yAxesOf({
        yAxis: {
          title: { text: 'RSI' },
          min: 0,
          max: 100,
          plotLines: [
            { value: 30, width: 1, dashStyle: 'Dash' },
            { value: 70, color: 'red' },
          ],
        },
      })
    ).toEqual([
      {
        title: 'RSI',
        min: 0,
        max: 100,
        log: false,
        opposite: false,
        format: undefined,
        plotLines: [
          { value: 30, dashed: true, width: 1, color: undefined },
          { value: 70, dashed: false, width: 1, color: 'red' },
        ],
        top: undefined,
        height: undefined,
      },
    ]);
    const [price, macd] = yAxesOf({
      yAxis: [
        { height: '64%', title: { text: 'Price' } },
        { top: '70%', height: '30%', offset: 0, opposite: true },
      ],
    });
    expect(price).toMatchObject({ title: 'Price', height: 64 });
    expect(macd).toMatchObject({ top: 70, height: 30, opposite: true });
  });

  test('reads a logarithmic scale, leaves out an empty title, and gives no axes without any', () => {
    expect(
      yAxesOf({ yAxis: { type: 'logarithmic', title: { text: '' } } })[0]
    ).toMatchObject({ log: true, title: undefined });
    expect(
      yAxesOf({ yAxis: { labels: { format: '{value}%' } } })[0]!.format
    ).toBe('{value}%');
    expect(yAxesOf({})).toEqual([]);
    expect(yAxesOf(null)).toEqual([]);
  });

  test('stacks axes in panes only when there are several, each with a height', () => {
    expect(
      stackedPanes(yAxesOf({ yAxis: [{ height: '64%' }, { height: '30%' }] }))
    ).toBe(true);
    expect(stackedPanes(yAxesOf({ yAxis: [{}, { height: '30%' }] }))).toBe(
      false
    );
    expect(stackedPanes(yAxesOf({ yAxis: { height: '30%' } }))).toBe(false);
  });
});

describe('seriesOf and markersOf', () => {
  test("read each series' type, color, dashes, width and markers", () => {
    expect(
      seriesOf({
        series: [
          { type: 'column', color: '#123456' },
          {
            dashStyle: 'ShortDash',
            lineWidth: 0,
            marker: { enabled: true, radius: 3, symbol: 'circle' },
          },
          { dashStyle: 'Dot' },
          'not a series',
        ],
      })
    ).toEqual([
      {
        type: 'column',
        color: '#123456',
        dash: undefined,
        lineWidth: undefined,
        marker: { enabled: undefined, radius: undefined, symbol: undefined },
      },
      {
        type: undefined,
        color: undefined,
        dash: 'dashed',
        lineWidth: 0,
        marker: { enabled: true, radius: 3, symbol: 'circle' },
      },
      expect.objectContaining({ dash: 'dotted' }),
      expect.objectContaining({ type: undefined, dash: undefined }),
    ]);
    expect(seriesOf({})).toEqual([]);
  });

  test("read the markers from the lines' options, then all the series'", () => {
    expect(
      markersOf({ plotOptions: { line: { marker: { enabled: false } } } })
    ).toBe(false);
    expect(
      markersOf({
        plotOptions: {
          line: {},
          series: { marker: { enabled: true } },
        },
      })
    ).toBe(true);
    expect(markersOf({})).toBeUndefined();
  });
});

describe('stackingOf and legendEnabledOf', () => {
  test("read a type's stacking, else every series', and whether the legend shows", () => {
    const config = {
      plotOptions: {
        column: { stacking: 'normal' },
        line: { stacking: null },
        series: { stacking: 'percent' },
      },
      legend: { enabled: true },
    };
    expect(stackingOf(config, 'column')).toBe('normal');
    expect(stackingOf(config, 'bar')).toBe('percent');
    // A type's own setting wins, even one that stacks nothing
    expect(stackingOf(config, 'line')).toBeUndefined();
    expect(
      stackingOf({ plotOptions: { column: { stacking: 'x' } } }, 'column')
    ).toBeUndefined();
    expect(stackingOf({}, 'column')).toBeUndefined();
    expect(legendEnabledOf(config)).toBe(true);
    expect(legendEnabledOf({ legend: { enabled: false } })).toBe(false);
    expect(legendEnabledOf({ legend: {} })).toBeUndefined();
    expect(legendEnabledOf('{}')).toBeUndefined();
  });
});

describe('axisTitleOf', () => {
  test("reads an axis's title, else the chart's own, and none for an empty text", () => {
    const config = {
      yAxis: [{ title: { text: 'Price' } }, { title: { text: '' } }, {}],
    };
    expect(axisTitleOf(config, 0)).toBe('Price');
    expect(axisTitleOf(config, 1)).toBeUndefined();
    expect(axisTitleOf(config, 2)).toBe('Values');
    expect(axisTitleOf(config, 3)).toBe('Values');
    // One axis's title is every axis's
    expect(
      axisTitleOf({ yAxis: { title: { text: null } } }, 1)
    ).toBeUndefined();
    expect(axisTitleOf({}, 0, 'rhr')).toBe('rhr');
  });
});

describe('colorAxisOf and dataLabelsOf', () => {
  test("read the color axis's bounds and the data labels' format", () => {
    const config = {
      colorAxis: { min: -1, max: 1 },
      plotOptions: {
        series: {
          dataLabels: { enabled: true, format: '{point.value:.2f}' },
        },
      },
    };
    expect(colorAxisOf(config)).toEqual({ min: -1, max: 1 });
    expect(dataLabelsOf(config)).toEqual({
      enabled: true,
      format: '{point.value:.2f}',
    });
    expect(colorAxisOf({})).toEqual({ min: undefined, max: undefined });
    expect(dataLabelsOf({})).toEqual({ enabled: false, format: undefined });
  });

  test("read the data labels' own color, size, weight and outline, the first series' over plotOptions'", () => {
    expect(
      dataLabelsOf({
        plotOptions: {
          series: {
            dataLabels: {
              enabled: true,
              color: '#123456',
              style: { fontSize: '14px', fontWeight: 'bold', color: '#abcdef' },
            },
          },
        },
        series: [
          { dataLabels: { style: { fontSize: 9, textOutline: '1px white' } } },
        ],
      })
    ).toMatchObject({
      enabled: true,
      // As Highcharts reads it, the labels' color over their style's
      color: '#123456',
      fontSize: 9,
      fontWeight: 'bold',
      textOutline: '1px white',
    });
    // Highcharts' contrast, and a size in another unit, aren't the Config's own
    expect(
      dataLabelsOf({
        plotOptions: {
          series: {
            dataLabels: { color: 'contrast', style: { fontSize: '0.8em' } },
          },
        },
      })
    ).toEqual({ enabled: false });
  });

  test("read the color axis's stops, low to high, or its ends", () => {
    expect(
      colorAxisOf({
        colorAxis: {
          stops: [
            [1, '#0000ff'],
            [0, '#ff0000'],
            [0.3, '#ffffff'],
          ],
        },
      }).stops
    ).toEqual([
      [0, '#ff0000'],
      [0.3, '#ffffff'],
      [1, '#0000ff'],
    ]);
    expect(
      colorAxisOf({ colorAxis: { minColor: '#fff', maxColor: '#000' } }).stops
    ).toEqual([
      [0, '#fff'],
      [1, '#000'],
    ]);
    expect(colorAxisOf({ colorAxis: { minColor: '#fff' } }).stops).toBe(
      undefined
    );
    expect(stopsOf([[0, '#fff'], 'red'])).toBe(undefined);
  });

  test("let the first series' data labels win over all the series'", () => {
    expect(
      dataLabelsOf({
        plotOptions: { series: { dataLabels: { enabled: true } } },
        series: [
          { dataLabels: { format: '{(multiply point.value 100):.2f}' } },
        ],
      })
    ).toEqual({ enabled: true, format: '{(multiply point.value 100):.2f}' });
  });
});

describe('formatValue', () => {
  test('writes a negative number that rounds to zero as 0, as a table does, not -0', () => {
    expect(formatValue('{y:.2f}', -0.001)).toBe('0.00');
    expect(formatValue('{point.value:.1f}', -0.01, { localized: true })).toBe(
      '0.0'
    );
    expect(formatValue('{value:.0f}', -0.3, { localized: true })).toBe('0');
    expect(
      formatValue('{(multiply value 100):.1f}%', -0.0001, { localized: true })
    ).toBe('0.0%');
    expect(formatValue('{y}', -0, { localized: true })).toBe('0');
    expect(formatValue('{y}', -0.001, { maxDecimals: 2 })).toBe('0');
    expect(
      formatValue('{y}', -0.001, { localized: true, maxDecimals: 2 })
    ).toBe('0');
    // A negative that doesn't round to zero keeps its sign
    expect(formatValue('{y:.2f}', -0.006)).toBe('-0.01');
    expect(formatValue('{y:.1f}', -0.06, { localized: true })).toBe('-0.1');
  });

  test('puts the value in a format, with its decimals', () => {
    expect(formatValue('{point.value:.2f}', 0.12345)).toBe('0.12');
    expect(formatValue('{y} ppm', 412.5)).toBe('412.5 ppm');
    expect(formatValue(undefined, 3)).toBe('3');
  });

  test("applies Highcharts' multiply and divide helpers", () => {
    expect(formatValue('{(multiply point.value 100):.2f}%', 0.1234)).toBe(
      '12.34%'
    );
    expect(formatValue('{(divide value 1000):.1f}k', 2500)).toBe('2.5k');
    expect(formatValue('{point.name}', 1)).toBe('{point.name}');
  });
});
