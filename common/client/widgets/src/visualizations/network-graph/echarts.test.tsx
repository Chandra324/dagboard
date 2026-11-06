// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { ECElementEvent } from 'echarts/core';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import type { ChartLook } from '../../shared/chart-theme.ts';
import type { EChartProps } from '../../shared/custom/EChart.tsx';
import NetworkGraphWidget, {
  forceLayout,
  graphData,
  networkGraphOption,
  nodeSpot,
} from './echarts.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The chart as the widget gives it, whose clicks the tests send
const chart = vi.hoisted(() => ({
  props: undefined as EChartProps | undefined,
}));
vi.mock('../../shared/custom/EChart.tsx', () => ({
  default: (props: EChartProps) => {
    chart.props = props;
    return null;
  },
}));

const LOOK: ChartLook = {
  colors: ['#2f8f94'],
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

const NODES = [
  {
    id: 'USD',
    name: 'USD',
    color: '#ff0000',
    marker: { radius: 16 },
    custom: { value: 2 },
  },
  {
    id: 'GBP',
    name: 'GBP',
    color: undefined,
    marker: { radius: 12 },
    custom: { value: 1 },
  },
];
const custom = { length: undefined, directed: false };
const ARCS = [
  { from: 'USD', to: 'GBP', width: 4, color: undefined, custom },
  { from: 'GBP', to: 'JPY', width: 3, color: '#00ff00', custom },
];

describe('graphData', () => {
  it("takes the Nodes' nodes, and adds one for each end of an arc that none of them is", () => {
    const data = graphData(NODES, ARCS);
    expect(data.nodes).toEqual([
      { id: 'USD', radius: 16, color: '#ff0000', value: 2 },
      { id: 'GBP', radius: 12, color: undefined, value: 1 },
      { id: 'JPY', radius: 4 },
    ]);
    expect(data.links).toEqual([
      { from: 'USD', to: 'GBP', width: 4, color: undefined },
      { from: 'GBP', to: 'JPY', width: 3, color: '#00ff00' },
    ]);
  });
});

describe('forceLayout', () => {
  // A chain of five nodes
  const links: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
  ];

  it('places the nodes the same way each time, filling the frame', () => {
    const positions = forceLayout(5, links);
    expect(forceLayout(5, links)).toEqual(positions);
    const xs = positions.map(([x]) => x);
    const ys = positions.map(([, y]) => y);
    expect(Math.min(...xs)).toBeCloseTo(-400);
    expect(Math.max(...xs)).toBeCloseTo(400);
    expect(Math.min(...ys)).toBeCloseTo(-250);
    expect(Math.max(...ys)).toBeCloseTo(250);
  });

  it('keeps linked nodes closer than unlinked ones', () => {
    const positions = forceLayout(5, links);
    const distance = (a: number, b: number) =>
      Math.hypot(
        positions[a]![0] - positions[b]![0],
        positions[a]![1] - positions[b]![1]
      );
    expect(distance(0, 1)).toBeLessThan(distance(0, 4));
    expect(distance(2, 3)).toBeLessThan(distance(0, 4));
  });

  it('places a single node in the middle', () => {
    expect(forceLayout(1, [])).toEqual([[0, 0]]);
  });
});

describe('nodeSpot', () => {
  it('places an element as large as the node where the plot draws it, the frame stretched to the plot', () => {
    expect(nodeSpot([0, 0], 8)).toMatchObject({
      left: 'calc(32px + (100% - 64px) * 0.5)',
      top: 'calc(36px + (100% - 60px) * 0.5)',
      width: 16,
      height: 16,
    });
    expect(nodeSpot([-400, 250], 4)).toMatchObject({
      left: 'calc(32px + (100% - 64px) * 0)',
      top: 'calc(36px + (100% - 60px) * 1)',
    });
  });
});

describe('networkGraphOption', () => {
  const option = networkGraphOption(
    graphData(NODES, ARCS),
    LOOK
  ) as unknown as {
    tooltip: {
      formatter: (p: { dataType?: string; dataIndex: number }) => string;
    };
    xAxis: { min: number; max: number };
    yAxis: { min: number; max: number; inverse: boolean };
    series: {
      layout: string;
      coordinateSystem: string;
      draggable: boolean;
      itemStyle: { color: string };
      data: {
        name: string;
        value: [number, number];
        symbolSize: number;
        itemStyle?: { color: string };
      }[];
      links: {
        source: string;
        target: string;
        lineStyle: { width: number; color?: string };
      }[];
    }[];
  };
  const [series] = option.series;

  it('describes the graph by its size', () => {
    expect(
      (option as unknown as { aria: { label: { description: string } } }).aria
        .label.description
    ).toBe('Network graph with 3 nodes and 2 links.');
  });

  it('places the nodes as forceLayout does, on hidden axes over its frame', () => {
    expect(series!.layout).toBe('none');
    expect(series!.coordinateSystem).toBe('cartesian2d');
    expect(option.xAxis).toMatchObject({ show: false, min: -400, max: 400 });
    expect(option.yAxis).toMatchObject({
      show: false,
      min: -250,
      max: 250,
      inverse: true,
    });
    expect(series!.data.map((node) => node.value)).toEqual(
      forceLayout(3, [
        [0, 1],
        [1, 2],
      ])
    );
  });

  it('draws each node as large as its radius, in its color or the series', () => {
    expect(series!.draggable).toBe(false);
    expect(series!.itemStyle.color).toBe(LOOK.colors[0]);
    expect(
      series!.data.map((node) => [
        node.name,
        node.symbolSize,
        node.itemStyle?.color,
      ])
    ).toEqual([
      ['USD', 32, '#ff0000'],
      ['GBP', 24, undefined],
      ['JPY', 8, undefined],
    ]);
    expect(series!.links).toEqual([
      { source: 'USD', target: 'GBP', lineStyle: { width: 4 } },
      {
        source: 'GBP',
        target: 'JPY',
        lineStyle: { width: 3, color: '#00ff00' },
      },
    ]);
  });

  it("gives a node's name and value in its tooltip, and none for a link", () => {
    expect(option.tooltip.formatter({ dataType: 'node', dataIndex: 0 })).toBe(
      'USD<br/><b>2</b>'
    );
    expect(option.tooltip.formatter({ dataType: 'node', dataIndex: 2 })).toBe(
      'JPY<br/><b></b>'
    );
    expect(option.tooltip.formatter({ dataType: 'edge', dataIndex: 0 })).toBe(
      ''
    );
  });
});

describe('the Network Graph on ECharts', () => {
  const arcs: TableType = [
    { name: 'start', type: 'str', values: ['USD', 'GBP'] },
    { name: 'end', type: 'str', values: ['GBP', 'CHF'] },
    { name: 'weight', type: 'float', values: [0.6, 0.5] },
  ];
  const nodes: TableType = [
    { name: 'id', type: 'str', values: ['USD', 'GBP', 'CHF'] },
    { name: 'size', type: 'float', values: [1, 1, 1] },
  ];

  // Draws the graph with `selected` as its Selected Node, and gives what it sends on a click
  function draw(selected: string | undefined) {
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
    const onWidgetUpdate = vi.fn();
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() =>
      root.render(
        <MantineProvider>
          <NetworkGraphWidget
            label=""
            disabled={false}
            required={false}
            settings={{ Config: '{}', CSS: '', 'Node Size Scale Factor': 8 }}
            inputs={{ Arcs: arcs, Nodes: nodes }}
            outputs={{ 'Selected Node': selected as string }}
            onWidgetUpdate={onWidgetUpdate}
          />
        </MantineProvider>
      )
    );
    return {
      onWidgetUpdate,
      container,
      unmount: () => act(() => root.unmount()),
    };
  }
  const click = (dataType: string, dataIndex: number) =>
    chart.props!.onPointClick!(
      { dataType, dataIndex } as ECElementEvent,
      undefined!
    );
  // The drawn nodes whose names are in bold
  const boldNodes = () =>
    (
      chart.props!.option as {
        series: { data: { name: string; label?: { fontWeight?: string } }[] }[];
      }
    ).series[0]!.data.filter((node) => node.label?.fontWeight === 'bold').map(
      (node) => node.name
    );

  it("sends the clicked node's id as its Selected Node, and nothing for a link", () => {
    const { onWidgetUpdate, unmount } = draw(undefined);
    expect(boldNodes()).toEqual([]);
    click('node', 1);
    expect(onWidgetUpdate).toHaveBeenCalledWith({ 'Selected Node': 'GBP' });
    onWidgetUpdate.mockClear();
    click('edge', 0);
    expect(onWidgetUpdate).not.toHaveBeenCalled();
    unmount();
  });

  it('gives each node a button, pressed while it is selected, which selects it too', () => {
    const { onWidgetUpdate, container, unmount } = draw('GBP');
    const buttons = [...container.querySelectorAll('button')];
    expect(
      buttons.map((button) => [
        button.getAttribute('aria-label'),
        button.getAttribute('aria-pressed'),
      ])
    ).toEqual([
      ['USD', 'false'],
      ['GBP', 'true'],
      ['CHF', 'false'],
    ]);
    act(() => buttons[2]!.click());
    expect(onWidgetUpdate).toHaveBeenCalledWith({ 'Selected Node': 'CHF' });
    unmount();
  });

  it('shows the selected node in bold, and clears it on a second click', () => {
    const { onWidgetUpdate, unmount } = draw('GBP');
    expect(boldNodes()).toEqual(['GBP']);
    click('node', 1);
    expect(onWidgetUpdate).toHaveBeenCalledWith({ 'Selected Node': '' });
    click('node', 2);
    expect(onWidgetUpdate).toHaveBeenLastCalledWith({ 'Selected Node': 'CHF' });
    unmount();
  });
});
