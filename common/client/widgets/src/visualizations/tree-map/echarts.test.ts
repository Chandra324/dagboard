import { describe, expect, it } from 'vitest';

import type { ChartLook } from '../../shared/chart-theme.ts';
import type { FlatNode } from '../../shared/utils/echarts-tree.ts';
import { treeMapOption } from './echarts.tsx';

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
  animation: true,
  renderer: 'canvas',
};

const DATA: FlatNode[] = [
  { id: 'A', parent: '', name: 'A' },
  { id: 'A|G', parent: 'A', name: 'G' },
  { id: 'A|G|x', parent: 'A|G', name: 'x', value: 1 },
  { id: 'A|G|y', parent: 'A|G', name: 'y', value: 2 },
];

type Item = { name: string; itemStyle: { color: string }; children: Item[] };
type Option = {
  series: {
    type: string;
    roam: boolean;
    nodeClick: unknown;
    breadcrumb: { show: boolean };
    data: Item[];
    levels: { upperLabel?: { show: boolean; fontSize: number } }[];
  }[];
};

const leaves = (option: Option) =>
  option.series[0]!.data[0]!.children[0]!.children;

describe('treeMapOption', () => {
  it('draws the whole tree at once, with each parent named above its children', () => {
    const option = treeMapOption(DATA, true, LOOK, {
      top: 20,
      inner: 14,
    }) as unknown as Option;
    const [series] = option.series;
    expect(series!.type).toBe('treemap');
    expect(series!.roam).toBe(false);
    expect(series!.nodeClick).toBe(false);
    expect(series!.breadcrumb.show).toBe(false);
    expect(series!.levels[1]!.upperLabel).toMatchObject({
      show: true,
      fontSize: 20,
    });
    expect(series!.levels[2]!.upperLabel).toMatchObject({
      show: true,
      fontSize: 14,
    });
  });

  it("colors each node by its place in the data with one value column, else in the series' color", () => {
    const byPoint = treeMapOption(DATA, true, LOOK, {
      top: 20,
      inner: 14,
    }) as unknown as Option;
    expect(leaves(byPoint).map((leaf) => leaf.itemStyle.color)).toEqual([
      LOOK.colors[2],
      LOOK.colors[0],
    ]);
    const plain = treeMapOption(DATA, false, LOOK, {
      top: 20,
      inner: 14,
    }) as unknown as Option;
    expect(leaves(plain).map((leaf) => leaf.itemStyle.color)).toEqual([
      LOOK.colors[0],
      LOOK.colors[0],
    ]);
  });
});
