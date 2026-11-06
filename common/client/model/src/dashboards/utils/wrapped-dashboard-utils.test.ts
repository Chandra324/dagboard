import { describe, expect, test } from 'vitest';

import type { Edge } from '../types/DashboardWrapper.ts';
import type { NamedVariable } from '../types/LatestWidgetConfig.ts';
import {
  findDependantNodes,
  findParentNodes,
  mergeValues,
} from './wrapped-dashboard-utils.ts';

function edge(
  sourceNodeId: number,
  targetNodeId: number,
  targetVariableName = 'x'
): Edge {
  return {
    sourceNodeId,
    sourceVariableName: '',
    targetNodeId,
    targetVariableName,
  };
}

function sorted(nodeIds: number[]): number[] {
  return [...nodeIds].sort((a, b) => a - b);
}

// 1 feeds 2 and 3, which both feed 4, which feeds 5
const diamond = [
  edge(1, 2),
  edge(1, 3),
  edge(2, 4, 'a'),
  edge(3, 4, 'b'),
  edge(4, 5),
];

// 1 feeds 2, 2 and 3 feed each other, and 3 feeds 4: a cycle stored before the editor refused them
const storedCycle = [edge(1, 2, 'a'), edge(2, 3), edge(3, 2, 'b'), edge(3, 4)];

// n diamonds stacked on top of each other, so there are 2^n paths from the top to the bottom
function stackedDiamonds(n: number): Edge[] {
  return Array.from({ length: n }).flatMap((_, i) => {
    const [top, left, right, bottom] = [3 * i, 3 * i + 1, 3 * i + 2, 3 * i + 3];
    return [
      edge(top, left),
      edge(top, right),
      edge(left, bottom, 'a'),
      edge(right, bottom, 'b'),
    ];
  });
}

describe('findDependantNodes', () => {
  test('returns the node and those downstream of it, each once, after the nodes they lead to', () => {
    expect(findDependantNodes(diamond, 1)).toEqual([5, 4, 2, 3, 1]);
    expect(findDependantNodes(diamond, 3)).toEqual([5, 4, 3]);
    expect(findDependantNodes(diamond, 5)).toEqual([5]);
  });

  test('returns only the node when it has no edges', () => {
    expect(findDependantNodes([], 7)).toEqual([7]);
  });

  test('stops on a stored cycle', () => {
    expect(sorted(findDependantNodes(storedCycle, 1))).toEqual([1, 2, 3, 4]);
    expect(sorted(findDependantNodes(storedCycle, 3))).toEqual([2, 3, 4]);
    expect(findDependantNodes([edge(1, 1)], 1)).toEqual([1]);
  });

  test('walks each node once on stacked diamonds', () => {
    expect(sorted(findDependantNodes(stackedDiamonds(40), 0))).toEqual(
      Array.from({ length: 121 }).map((_, i) => i)
    );
  });
});

describe('findParentNodes', () => {
  test('returns the node and those upstream of it, each once, after the nodes feeding them', () => {
    expect(findParentNodes(diamond, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(findParentNodes(diamond, 2)).toEqual([1, 2]);
    expect(findParentNodes(diamond, 1)).toEqual([1]);
  });

  test("doesn't walk through the excluded parents", () => {
    expect(findParentNodes(diamond, 5, [1])).toEqual([2, 3, 4, 5]);
    expect(findParentNodes(diamond, 5, [4])).toEqual([5]);
    expect(findParentNodes(diamond, 1, [1])).toEqual([1]);
  });

  test('stops on a stored cycle', () => {
    expect(sorted(findParentNodes(storedCycle, 4))).toEqual([1, 2, 3, 4]);
    expect(sorted(findParentNodes(storedCycle, 4, [1]))).toEqual([2, 3, 4]);
    expect(findParentNodes([edge(1, 1)], 1)).toEqual([1]);
  });

  test('walks each node once on stacked diamonds', () => {
    expect(sorted(findParentNodes(stackedDiamonds(40), 120))).toEqual(
      Array.from({ length: 121 }).map((_, i) => i)
    );
  });
});

describe('mergeValues', () => {
  const series = (name: string, values: number[]) =>
    ({
      name,
      type: 'FLOAT',
      container: 'SERIES',
      value: [
        { name: 'timestamp', values: values.map((_, i) => new Date(i)) },
        { name: '', values },
      ],
    }) as unknown as NamedVariable;

  test("keeps the values the update doesn't give, and an equal one as it was, so a widget doesn't draw it again", () => {
    const before = [series('', [1, 2]), series('trend', [3, 4])];
    const merged = mergeValues(before, [
      series('', [1, 2]),
      series('trend', [3, 5]),
      series('cycle', [6]),
    ]);
    expect(merged.map(({ name }) => name)).toEqual(['', 'trend', 'cycle']);
    expect(merged[0]).toBe(before[0]);
    expect(merged[1]!.value).toEqual(series('trend', [3, 5]).value);
  });
});
