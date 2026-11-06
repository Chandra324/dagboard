// @vitest-environment jsdom
// The Sunburst Chart, the Tree Map and the Pie Chart on a table they can't draw: a calm
// note on what they need in the chart's place, and no chart.
import { act, type ReactNode } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PieChartWidget from '../../visualizations/pie-chart/echarts.tsx';
import SunburstWidget from '../../visualizations/sunburst-chart/echarts.tsx';
import TreeMapWidget from '../../visualizations/tree-map/echarts.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const drawn = vi.hoisted(() => ({ charts: 0 }));
vi.mock('./EChart.tsx', () => ({
  default: () => {
    drawn.charts++;
    return null;
  },
}));

const STARTER: TableType = [
  { name: 'number', type: 'int', values: [1, 2, 3] },
  { name: 'square', type: 'float', values: [1, 4, 9] },
];
const FITS: TableType = [
  { name: 'level', type: 'str', isIndex: true, values: ['a', 'b', 'c'] },
  { name: 'value', type: 'float', values: [1, 4, 9] },
];

let root: Root;
let container: HTMLDivElement;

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
  drawn.charts = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const WIDGETS = [
  ['Sunburst Chart', SunburstWidget, 'A sunburst needs'],
  ['Tree Map', TreeMapWidget, 'A tree map needs'],
  ['Pie Chart', PieChartWidget, 'A pie chart needs'],
] as const;

function draw(widget: (typeof WIDGETS)[number][1], table: TableType) {
  const Widget = widget as unknown as (props: object) => ReactNode;
  const props = {
    inputs: { '': table },
    outputs: { 'Selected Point': [] },
    settings: {
      Config: '{}',
      'Value Column Name': 'value',
      'Color Value Column Name': '',
    },
    onWidgetUpdate: () => {},
    label: '',
    disabled: false,
    required: false,
  };
  act(() =>
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <Widget {...props} />
        </MantineEmotionProvider>
      </MantineProvider>
    )
  );
}

const guidance = () =>
  container.querySelector('[data-testid="chart-guidance"]');

describe.each(WIDGETS)('the %s', (_name, Widget, needs) => {
  it("shows what it needs in the chart's place, for a table without its columns", () => {
    draw(Widget, STARTER);
    expect(guidance()?.textContent).toContain(needs);
    expect(guidance()?.textContent).toContain(
      'This table has number, square, and no index.'
    );
    expect(drawn.charts).toBe(0);
  });

  it('draws the chart for a table that fits', () => {
    draw(Widget, FITS);
    expect(guidance()).toBeNull();
    expect(drawn.charts).toBeGreaterThan(0);
  });
});
