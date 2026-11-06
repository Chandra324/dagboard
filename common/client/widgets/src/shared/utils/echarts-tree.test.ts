import { describe, expect, it } from 'vitest';

import {
  brighten,
  contrastOf,
  nodeTooltip,
  treeOf,
  type FlatNode,
} from './echarts-tree.ts';

const PALETTE = ['#2f8f94', '#d9822b', '#5d7cc4'];

// Two managers, their strategies and their tickers, as the converters give them
const DATA: FlatNode[] = [
  { id: 'A', parent: '', name: 'A' },
  { id: 'B', parent: '', name: 'B' },
  { id: 'A|G', parent: 'A', name: 'G' },
  { id: 'B|M', parent: 'B', name: 'M' },
  { id: 'A|G|x', parent: 'A|G', name: 'x', value: 1 },
  { id: 'A|G|y', parent: 'A|G', name: 'y', value: 2 },
  { id: 'B|M|z', parent: 'B|M', name: 'z', value: 3 },
];

describe('brighten', () => {
  it("adds a share of the full scale to each channel, as Highcharts' does", () => {
    expect(brighten('#808080', 0.25)).toBe('rgba(191,191,191,1)');
    expect(brighten('#808080', -1)).toBe('rgba(0,0,0,1)');
    expect(brighten('#808080', 0)).toBe('#808080');
  });
});

describe('contrastOf', () => {
  it('reads black on a light color and white on a dark one', () => {
    expect(contrastOf('#ffffff')).toBe('#000000');
    expect(contrastOf('#2f8f94')).toBe('#000000');
    expect(contrastOf('#155e62')).toBe('#ffffff');
  });
});

describe('treeOf', () => {
  it('nests the nodes by their parents, in their order', () => {
    const tree = treeOf(DATA, {
      palette: PALETTE,
      byPoint: () => false,
      brightness: () => undefined,
    });
    expect(
      tree.map((node) => [
        node.node.name,
        node.level,
        node.children.map((child) => [
          child.node.name,
          child.children.map((leaf) => [leaf.node.name, leaf.level]),
        ]),
      ])
    ).toEqual([
      [
        'A',
        1,
        [
          [
            'G',
            [
              ['x', 3],
              ['y', 3],
            ],
          ],
        ],
      ],
      ['B', 1, [['M', [['z', 3]]]]],
    ]);
    // Without a level that colors by point, every node is in the series' color
    expect(tree[1]!.children[0]!.children[0]!.color).toBe(PALETTE[0]);
  });

  it("colors a level by point, at each node's place in the data, and brightens its children", () => {
    const tree = treeOf(DATA, {
      palette: PALETTE,
      byPoint: (level) => level == 2,
      brightness: (level) => (level == 3 ? 0.5 : undefined),
    });
    const [a, b] = tree;
    expect(a!.color).toBe(PALETTE[0]);
    // G is the data's third node and M its fourth
    expect(a!.children[0]!.color).toBe(PALETTE[2]);
    expect(b!.children[0]!.color).toBe(PALETTE[0]);
    // The first child keeps its parent's color, and the second of two is a quarter brighter
    const [x, y] = a!.children[0]!.children;
    expect(x!.color).toBe(PALETTE[2]);
    expect(y!.color).toBe(brighten(PALETTE[2]!, 0.25));
  });

  it('leaves out a node whose parent is missing', () => {
    const tree = treeOf([...DATA, { id: 'C|Q', parent: 'C', name: 'Q' }], {
      palette: PALETTE,
      byPoint: () => true,
      brightness: () => undefined,
    });
    expect(tree.map((node) => node.node.name)).toEqual(['A', 'B']);
  });
});

describe('nodeTooltip', () => {
  const encode = (text: string) => text.replace(/</g, '&lt;');

  it("gives a node's name, its value and its color value, by their columns' names", () => {
    const [node] = treeOf(
      [
        {
          id: 'x',
          parent: '',
          name: '<x>',
          value: 1,
          custom: {
            valueColName: 'market_value',
            colorValueColName: 'pnl',
            colorValue: -2,
          },
        },
      ],
      { palette: PALETTE, byPoint: () => false, brightness: () => undefined }
    );
    expect(nodeTooltip(node!, 1, encode)).toBe(
      '<b>&lt;x></b><br/><b>market_value:</b> 1<br/><b>pnl:</b> -2'
    );
  });

  it("gives a parent's name and the sum of its children", () => {
    const [node] = treeOf(DATA, {
      palette: PALETTE,
      byPoint: () => false,
      brightness: () => undefined,
    });
    expect(nodeTooltip(node!, 3, encode)).toBe('<b>A</b><br/>3');
  });
});
