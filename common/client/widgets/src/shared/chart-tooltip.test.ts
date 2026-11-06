// @vitest-environment jsdom
// jsdom provides the DOM that ECharts' tooltips draw in. The charts' tooltips show numbers as a
// person writes them, without a sum's float noise: the theme's valueFormatter for those
// ECharts lays out itself, and the widgets' own formatters for the rest.
import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import {
  BoxplotChart,
  CandlestickChart,
  LineChart,
  SunburstChart,
  TreemapChart,
} from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { init, use, type EChartsCoreOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sunburstOption } from '../visualizations/sunburst-chart/echarts.tsx';
import { treeMapOption } from '../visualizations/tree-map/echarts.tsx';
import { echartsTheme, type ChartLook } from './chart-theme.ts';
import type { FlatNode } from './utils/echarts-tree.ts';

use([
  BoxplotChart,
  CandlestickChart,
  LineChart,
  SunburstChart,
  TreemapChart,
  GridComponent,
  TooltipComponent,
  SVGRenderer,
]);

const LOOK: ChartLook = {
  colors: ['#2f8f94', '#d9822b', '#5d7cc4'],
  colorAxis: ['#ffffff', '#000000'],
  candles: { up: 'green', upLine: 'green', down: 'red', downLine: 'red' },
  background: '#ffffff',
  text: '#2e2e2e',
  lines: '#dee2e6',
  tooltip: { background: '#ffffff', border: '#dee2e6' },
  fontFamily: 'Geist',
  fontSize: 16,
  animation: false,
  renderer: 'svg',
};

// Two holdings whose sum, their manager's value, is 3365551.0100000002 as floats add them
const custom = { valueColName: 'market_value' };
const HOLDINGS: FlatNode[] = [
  { id: 'Alice', parent: '', name: 'Alice', custom },
  {
    id: 'Alice|AAPL',
    parent: 'Alice',
    name: 'AAPL',
    value: 3180044.97,
    custom,
  },
  { id: 'Alice|MSFT', parent: 'Alice', name: 'MSFT', value: 185506.04, custom },
];

describe("the charts' tooltips", () => {
  beforeEach(async () => {
    await chooseLocale({ ...ENGLISH, formats: 'en-US' });
    // ECharts draws at its container's size, which jsdom's would leave none of, and measures text
    // on a canvas, which jsdom hasn't, so it estimates
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await chooseLocale(ENGLISH);
  });

  // The tooltip's text over the point at `dataIndex` of the chart's first series
  const tooltipOf = (option: EChartsCoreOption, dataIndex: number) => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    const chart = init(element, echartsTheme(LOOK), { renderer: 'svg' });
    chart.setOption(option);
    chart.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex });
    const tooltip = element.querySelector('.echarts-tooltip')?.textContent;
    chart.dispose();
    element.remove();
    return tooltip;
  };

  it("writes a line's value, as the line, bar and stock charts' tooltips show it", () => {
    const tooltip = tooltipOf(
      {
        tooltip: { trigger: 'axis' },
        xAxis: { type: 'time' },
        yAxis: { type: 'value' },
        series: [
          {
            type: 'line',
            name: 'Close',
            data: [[Date.UTC(2026, 9, 29), 0.1 + 0.2]],
          },
        ],
      },
      0
    );
    expect(tooltip).toContain('Close0.3');
  });

  it("writes a candle's and a box's values, with digit grouping", () => {
    const candle = tooltipOf(
      {
        tooltip: { trigger: 'axis' },
        xAxis: { type: 'time' },
        yAxis: { type: 'value', scale: true },
        series: [
          {
            type: 'candlestick',
            data: [[Date.UTC(2026, 9, 29), 1.1, 2.2000000000000002, 0.5, 3000]],
          },
        ],
      },
      0
    );
    expect(candle).toContain('open1.1close2.2lowest0.5highest3,000');
    const box = tooltipOf(
      {
        tooltip: { trigger: 'item' },
        xAxis: { type: 'category', data: ['a'] },
        yAxis: { type: 'value' },
        series: [
          {
            type: 'boxplot',
            data: [[1, 2.0000000000000004, 3, 4, 5000.5]],
          },
        ],
      },
      0
    );
    expect(box).toContain('min1Q12median3Q34max5,000.5');
  });

  it("shows a sunburst's sum without its float noise", () => {
    const tooltip = tooltipOf(sunburstOption(HOLDINGS, LOOK), 1);
    expect(tooltip).toBe('Alicemarket_value: 3,365,551.01');
  });

  it("shows a tree map's sum without its float noise", () => {
    const tooltip = tooltipOf(
      treeMapOption(HOLDINGS, true, LOOK, { top: 16, inner: 11 }),
      1
    );
    expect(tooltip).toBe('Alicemarket_value: 3,365,551.01');
  });
});
