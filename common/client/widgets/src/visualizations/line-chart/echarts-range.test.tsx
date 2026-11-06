// @vitest-environment jsdom
// The Line Chart's range on new data: the chart gives its widget the range it keeps with each new
// option, and the widget sends the range's rows of the new data, only where they changed.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import type { EChartProps } from '../../shared/custom/EChart.tsx';
import type { LineChartVizWidgetProps } from './config.ts';
import LineChartWidget from './echarts.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The chart as the widget gives it, whose range the tests give back
const chart = vi.hoisted(() => ({
  props: undefined as EChartProps | undefined,
}));
vi.mock('../../shared/custom/EChart.tsx', () => ({
  default: (props: EChartProps) => {
    chart.props = props;
    return null;
  },
}));

// A ticker's prices at 1, 2 and 3 s
const prices = (ticker: string, values: number[]): TableType =>
  [
    {
      name: 'timestamp',
      type: 'datetime',
      isIndex: true,
      values: [new Date(1000), new Date(2000), new Date(3000)],
    },
    { name: 'id', type: 'str', isIndex: true, values: values.map(() => ticker) },
    { name: '', type: 'float', values },
  ] as TableType;

// The rows at 2 s and 3 s
const lastTwo = (series: TableType) =>
  series.map((col) => ({ ...col, values: col.values.slice(1) })) as TableType;

function draw(
  root: ReturnType<typeof createRoot>,
  series: TableType,
  selected: TableType,
  onWidgetUpdate: LineChartVizWidgetProps['onWidgetUpdate']
) {
  act(() =>
    root.render(
      <MantineProvider>
        <LineChartWidget
          label=""
          disabled={false}
          required={false}
          inputs={{ '': series }}
          settings={
            {
              Config: '{}',
              CSS: '',
              ChartType: 'line',
              'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
              'Legend Format': '{symbol}{.field}',
            } as LineChartVizWidgetProps['settings']
          }
          outputs={
            { 'Selected Range': selected } as LineChartVizWidgetProps['outputs']
          }
          onWidgetUpdate={onWidgetUpdate}
        />
      </MantineProvider>
    )
  );
}

describe("the Line Chart's range on new data", () => {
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

  it("sends the range's rows of another ticker's data, and nothing for the same rows", () => {
    const aapl = prices('AAPL', [1, 2, 3]);
    const msft = prices('MSFT', [10, 20, 30]);
    const onWidgetUpdate = vi.fn();
    const root = createRoot(document.createElement('div'));
    // Zoomed to 2 s to 3 s, which its output holds, as the chart gives it back
    draw(root, aapl, lastTwo(aapl), onWidgetUpdate);
    chart.props!.onRange!([2000, 3000], undefined!);
    expect(onWidgetUpdate).not.toHaveBeenCalled();

    // Another ticker under the same zoom
    draw(root, msft, lastTwo(aapl), onWidgetUpdate);
    chart.props!.onRange!([2000, 3000], undefined!);
    expect(onWidgetUpdate).toHaveBeenCalledOnce();
    expect(onWidgetUpdate).toHaveBeenCalledWith({
      'Selected Range': lastTwo(msft),
    });
    act(() => root.unmount());
  });

  it('sends a range dragged while its output holds no value, as a saved dagboard reads one back', () => {
    const aapl = prices('AAPL', [1, 2, 3]);
    const onWidgetUpdate = vi.fn();
    const root = createRoot(document.createElement('div'));
    draw(root, aapl, null as unknown as TableType, onWidgetUpdate);
    chart.props!.onRange!([2000, 3000], undefined!);
    expect(onWidgetUpdate).toHaveBeenCalledWith({
      'Selected Range': lastTwo(aapl),
    });
    act(() => root.unmount());
  });
});
