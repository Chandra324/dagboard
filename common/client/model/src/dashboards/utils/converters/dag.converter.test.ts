import { describe, expect, test } from 'vitest';

import type {
  Edge,
  FunctionNode,
  InputWidgetNode,
  NodeType,
  VizWidgetNode,
} from '../../types/DashboardWrapper.ts';
import { FN_SETTING_TIMEOUT_MS } from '../../../core/utils/constants.ts';
import type { NamedVariable } from '../../types/LatestWidgetConfig.ts';
import { toDag } from './dag.converter.ts';

const slot = (name: string): NamedVariable => ({
  name,
  container: 'scalar',
  type: 'str',
});

const input = (): InputWidgetNode => ({
  type: 'inpWidget',
  label: 'input',
  subType: 'text',
  location: { level: 'dashboard' },
  inputs: [],
  outputs: [slot('')],
  settings: [],
});

const brick = (functionId: string): FunctionNode => ({
  type: 'function',
  functionId,
  inputs: [slot('x')],
  outputs: [slot('')],
  settings: [],
});

const chart = (): VizWidgetNode =>
  ({
    type: 'vizWidget',
    label: 'chart',
    subType: 'table',
    layouts: {},
    inputs: [slot('')],
    outputs: [],
    settings: [],
  }) as unknown as VizWidgetNode;

const edge = (
  sourceNodeId: number,
  targetNodeId: number,
  targetVariableName = 'x'
): Edge => ({
  sourceNodeId,
  sourceVariableName: '',
  targetNodeId,
  targetVariableName,
});

// input 1 → brick 2 → brick 3 → chart 4, brick 5 → chart 4 too, and input 6 → brick 7 → chart 8
const nodesById: Record<number, NodeType> = {
  1: input(),
  2: brick('f.two'),
  3: brick('f.three'),
  4: chart(),
  5: brick('f.five'),
  6: input(),
  7: brick('f.seven'),
  8: chart(),
};
const edges: Edge[] = [
  edge(1, 2),
  edge(2, 3),
  edge(3, 4, ''),
  edge(5, 4, 'y'),
  edge(6, 7),
  edge(7, 8, ''),
];

const nodeIds = (dag: ReturnType<typeof toDag>) =>
  Object.keys(dag.nodes ?? {})
    .map((id) => parseInt(id))
    .sort((a, b) => a - b);
const arcs = (dag: ReturnType<typeof toDag>) =>
  (dag.arcs ?? []).map((a) => `${a.source?.nodeId}→${a.target?.nodeId}`).sort();

describe('toDag', () => {
  test('with no root, takes every node and arc', () => {
    const dag = toDag(nodesById, edges);
    expect(nodeIds(dag)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(arcs(dag)).toHaveLength(6);
  });

  test("from a brick, keeps the brick's own wired inputs and the nodes upstream of it", () => {
    const dag = toDag(nodesById, edges, 3);
    // 3, its descendant 4, and all that feeds them
    expect(nodeIds(dag)).toEqual([1, 2, 3, 4, 5]);
    expect(arcs(dag)).toEqual(['1→2', '2→3', '3→4', '5→4']);
    expect(dag.nodes?.[3]?.function?.inputs?.map((i) => i.name)).toEqual(['x']);
    expect(nodeIds(toDag(nodesById, edges, 7))).toEqual([6, 7, 8]);
  });

  test("from an input, takes its descendants and what else feeds them, as an input change's run does", () => {
    expect(nodeIds(toDag(nodesById, edges, 1))).toEqual([1, 2, 3, 4, 5]);
    expect(nodeIds(toDag(nodesById, edges, 6))).toEqual([6, 7, 8]);
  });

  test("sends each brick's timeout, for the whole DAG and a sub-DAG from a root", () => {
    const timeout = (value: number): NamedVariable => ({
      name: FN_SETTING_TIMEOUT_MS,
      container: 'scalar',
      type: 'int',
      value,
    });
    const timed: Record<number, NodeType> = {
      ...nodesById,
      2: { ...brick('f.two'), settings: [timeout(600000)] },
      3: { ...brick('f.three'), settings: [timeout(0)] },
      7: { ...brick('f.seven'), settings: [timeout(5000)] },
    };
    const timeouts = (dag: ReturnType<typeof toDag>) =>
      Object.fromEntries(
        Object.entries(dag.nodes ?? {})
          .filter(([, n]) => n.function)
          .map(([id, n]) => [id, n.function?.timeoutMilliseconds])
      );

    expect(timeouts(toDag(timed, edges))).toEqual({
      2: 600000,
      3: undefined,
      5: undefined,
      7: 5000,
    });
    expect(timeouts(toDag(timed, edges, 1))).toEqual({
      2: 600000,
      3: undefined,
      5: undefined,
    });
    expect(timeouts(toDag(timed, edges, 7))).toEqual({ 7: 5000 });
  });
});
