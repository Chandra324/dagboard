import { describe, expect, test } from 'vitest';

import type { Edge, FunctionNode, NodeType } from '../types/DashboardWrapper.ts';
import type { NamedVariable } from '../types/LatestWidgetConfig.ts';
import {
  mapSlots,
  pruneWiring,
  replaceBrick,
  slotsMatch,
  switchedSlots,
  type Wiring,
} from './slot-mapping.ts';

function slot(
  name: string,
  type: NamedVariable['type'] = 'float',
  container: NamedVariable['container'] = 'series',
): NamedVariable {
  return { name, type, container } as NamedVariable;
}

function brick(
  functionId: string,
  inputs: NamedVariable[],
  outputs: NamedVariable[],
): FunctionNode {
  return {
    type: 'function',
    functionId,
    inputs,
    outputs,
    settings: [],
    doc: `${functionId}'s doc`,
  };
}

function edge(source: number, output: string, target: number, input: string): Edge {
  return {
    sourceNodeId: source,
    sourceVariableName: output,
    targetNodeId: target,
    targetVariableName: input,
  };
}

describe('slotsMatch', () => {
  test('the same container, and the same type or unknown on either side', () => {
    expect(slotsMatch(slot('a'), slot('b'))).toBe(true);
    expect(slotsMatch(slot('a', 'int'), slot('b'))).toBe(false);
    expect(slotsMatch(slot('a', 'unknown' as never), slot('b'))).toBe(true);
    expect(slotsMatch(slot('a'), slot('b', 'float', 'scalar'))).toBe(false);
    expect(slotsMatch(undefined, slot('b'))).toBe(false);
  });
});

describe('mapSlots', () => {
  test('slots of the same name and type map to each other', () => {
    const from = {
      inputs: [slot('prices'), slot('window', 'int', 'scalar')],
      outputs: [slot('z')],
    };
    expect(mapSlots(from, from)).toEqual({
      inputs: { prices: 'prices', window: 'window' },
      outputs: { z: 'z' },
    });
  });

  test('a renamed slot maps to the only one left of its type', () => {
    const from = {
      inputs: [slot('prices'), slot('window', 'int', 'scalar')],
      outputs: [slot('z')],
    };
    const to = {
      inputs: [slot('series'), slot('window', 'int', 'scalar')],
      outputs: [slot('score')],
    };
    expect(mapSlots(from, to)).toEqual({
      inputs: { prices: 'series', window: 'window' },
      outputs: { z: 'score' },
    });
  });

  test("a slot of the same name whose type doesn't match maps to none", () => {
    const from = { inputs: [slot('window', 'int', 'scalar')], outputs: [] };
    const to = { inputs: [slot('window', 'str', 'scalar')], outputs: [] };
    expect(mapSlots(from, to).inputs).toEqual({ window: null });
  });

  test('where two slots left could take one, neither does', () => {
    const from = { inputs: [slot('a'), slot('b')], outputs: [] };
    const to = { inputs: [slot('c')], outputs: [] };
    expect(mapSlots(from, to).inputs).toEqual({ a: null, b: null });
  });

  test('a removed output maps to none, and a new input to nothing', () => {
    const from = { inputs: [slot('x')], outputs: [slot('mean'), slot('std', 'int', 'scalar')] };
    const to = { inputs: [slot('x'), slot('y', 'bool', 'scalar')], outputs: [slot('mean')] };
    expect(mapSlots(from, to)).toEqual({
      inputs: { x: 'x' },
      outputs: { mean: 'mean', std: null },
    });
  });

  test('an unknown type matches any of its container, so it maps by name, or when it is the only one', () => {
    const unknown = slot('data', 'unknown' as never);
    expect(
      mapSlots({ inputs: [unknown], outputs: [] }, { inputs: [slot('x')], outputs: [] }).inputs,
    ).toEqual({
      data: 'x',
    });
    expect(
      mapSlots({ inputs: [unknown], outputs: [] }, { inputs: [slot('x'), slot('y')], outputs: [] })
        .inputs,
    ).toEqual({ data: null });
  });
});

describe('replaceBrick', () => {
  // 1 feeds node 2's `prices`, and node 2's `z` feeds node 3 and has the alias `zscore`. Node 4
  // uses the same brick as node 2, fed by 1 too, and feeding node 3's other input.
  const old = brick(
    'examples/stats.zscore',
    [slot('prices'), slot('window', 'int', 'scalar')],
    [slot('z')],
  );
  const dagboard = (): Wiring => ({
    nodesById: {
      1: brick('examples/feeds.close', [], [slot('close')]),
      2: {
        ...old,
        inputs: [old.inputs[0]!, { ...old.inputs[1]!, fixtureValue: 20 } as NamedVariable],
        settings: [
          { name: 'cache', type: 'bool', container: 'scalar', value: true } as NamedVariable,
        ],
      },
      3: brick('examples/plot', [slot('a'), slot('b')], []),
      4: old,
    } as Record<number, NodeType>,
    edges: [
      edge(1, 'close', 2, 'prices'),
      edge(2, 'z', 3, 'a'),
      edge(1, 'close', 4, 'prices'),
      edge(4, 'z', 3, 'b'),
    ],
    nodeAliases: { zscore: { nodeId: 2, slotKey: 'z' }, other: { nodeId: 1, slotKey: 'close' } },
  });
  const next = brick(
    'examples/v02.stats.zscore',
    [slot('series'), slot('window', 'int', 'scalar'), slot('ddof', 'int', 'scalar')],
    [slot('score')],
  );

  test('keeps the id, the settings and the fixtures, and moves the wires and aliases', () => {
    const before = dagboard();
    const mapping = mapSlots(old, next);
    const after = replaceBrick(before, [2], next, mapping);
    expect(after.nodesById[2]).toEqual({
      ...next,
      settings: before.nodesById[2]!.settings,
      inputs: [next.inputs[0], { ...next.inputs[1], fixtureValue: 20 }, next.inputs[2]],
    });
    expect(after.edges).toEqual([
      edge(1, 'close', 2, 'series'),
      edge(2, 'score', 3, 'a'),
      edge(1, 'close', 4, 'prices'),
      edge(4, 'z', 3, 'b'),
    ]);
    expect(after.nodeAliases).toEqual({
      zscore: { nodeId: 2, slotKey: 'score' },
      other: { nodeId: 1, slotKey: 'close' },
    });
    expect(after.dropped).toEqual({ edges: [], aliases: {} });
    // the dagboard it was given is left as it was
    expect(before).toEqual(dagboard());
  });

  test('replaces several nodes with one mapping', () => {
    const after = replaceBrick(dagboard(), [2, 4], next, mapSlots(old, next));
    expect(after.nodesById[4]).toMatchObject({ functionId: 'examples/v02.stats.zscore' });
    expect(after.edges).toEqual([
      edge(1, 'close', 2, 'series'),
      edge(2, 'score', 3, 'a'),
      edge(1, 'close', 4, 'series'),
      edge(4, 'score', 3, 'b'),
    ]);
  });

  test("drops the wires and aliases of slots that map to none, or to a slot the brick doesn't have", () => {
    const after = replaceBrick(dagboard(), [2], next, {
      inputs: { prices: 'gone', window: 'window' },
      outputs: { z: null },
    });
    expect(after.edges).toEqual([edge(1, 'close', 4, 'prices'), edge(4, 'z', 3, 'b')]);
    expect(after.nodeAliases).toEqual({ other: { nodeId: 1, slotKey: 'close' } });
    expect(after.dropped).toEqual({
      edges: [edge(1, 'close', 2, 'prices'), edge(2, 'z', 3, 'a')],
      aliases: { zscore: { nodeId: 2, slotKey: 'z' } },
    });
  });

  test("drops a wire whose slots' types no longer match, and a fixture whose type doesn't", () => {
    const strings = brick(
      'examples/text',
      [slot('prices', 'str'), slot('window', 'str', 'scalar')],
      [slot('z', 'str')],
    );
    const after = replaceBrick(dagboard(), [2], strings, {
      inputs: { prices: 'prices', window: 'window' },
      outputs: { z: 'z' },
    });
    expect(after.nodesById[2]!.inputs[1]!.fixtureValue).toBeUndefined();
    expect(after.edges).toEqual([edge(1, 'close', 4, 'prices'), edge(4, 'z', 3, 'b')]);
    expect(after.dropped.edges).toEqual([edge(1, 'close', 2, 'prices'), edge(2, 'z', 3, 'a')]);
  });

  test('where two slots map to one, the first keeps its wire', () => {
    const after = replaceBrick(
      { ...dagboard(), edges: [edge(1, 'close', 2, 'prices'), edge(1, 'close', 2, 'window')] },
      [2],
      next,
      { inputs: { prices: 'series', window: 'series' }, outputs: {} },
    );
    expect(after.edges).toEqual([edge(1, 'close', 2, 'series')]);
    expect(after.dropped.edges).toEqual([edge(1, 'close', 2, 'window')]);
  });

  test('leaves an id with no function node alone', () => {
    const before = dagboard();
    const after = replaceBrick(before, [99], next, mapSlots(old, next));
    expect(after.nodesById).toEqual(before.nodesById);
    expect(after.edges).toEqual(before.edges);
  });
});

describe('pruneWiring', () => {
  const before = {
    inputs: [slot('prices'), slot('window', 'int', 'scalar')],
    outputs: [slot('z'), slot('n', 'int')],
  };
  const dagboard = (node: FunctionNode): Wiring => ({
    nodesById: {
      1: brick('feed', [], [slot('close'), slot('count', 'int')]),
      2: node,
      3: brick('plot', [slot('a'), slot('b', 'int')], []),
    },
    edges: [
      edge(1, 'close', 2, 'prices'),
      edge(1, 'count', 2, 'window'),
      edge(2, 'z', 3, 'a'),
      edge(2, 'n', 3, 'b'),
    ],
    nodeAliases: { zscore: { nodeId: 2, slotKey: 'z' }, count: { nodeId: 2, slotKey: 'n' } },
  });

  test('drops the wires and aliases of the slots the node no longer has', () => {
    const after = pruneWiring(dagboard(brick('stats', [slot('prices')], [slot('z')])), 2, before);
    expect(after.edges).toEqual([edge(1, 'close', 2, 'prices'), edge(2, 'z', 3, 'a')]);
    expect(after.nodeAliases).toEqual({ zscore: { nodeId: 2, slotKey: 'z' } });
  });

  test("drops the wires of a slot whose type changed so it doesn't match, and keeps an unchanged slot's", () => {
    const after = pruneWiring(
      dagboard(
        brick(
          'stats',
          [slot('prices', 'str'), slot('window', 'int', 'scalar')],
          [slot('z'), slot('n', 'int')],
        ),
      ),
      2,
      before,
    );
    // `window` was already wired to an int series: unchanged, so its wire stays as it was
    expect(after.edges).toEqual([
      edge(1, 'count', 2, 'window'),
      edge(2, 'z', 3, 'a'),
      edge(2, 'n', 3, 'b'),
    ]);
  });
});

describe('switchedSlots', () => {
  test("keeps the node's slots of the same name and type, with their values, and takes the rest from the new type", () => {
    const selections = { ...slot('Selections', 'str', 'array'), fixtureValue: ['A', 'B'] } as NamedVariable;
    const switched = switchedSlots(
      { inputs: [selections], outputs: [slot('', 'str', 'array')] },
      { inputs: [slot('Selections', 'str', 'array')], outputs: [slot('', 'str', 'scalar')] },
    );
    expect(switched).toEqual({ inputs: [selections], outputs: [slot('', 'str', 'scalar')] });
  });

  test("never keeps a slot of another name in the new type's place, though its type matches", () => {
    // A Date Range switched to a Date Picker, whose one output is named ''
    const switched = switchedSlots(
      { inputs: [], outputs: [slot('from_date', 'date', 'scalar'), slot('to_date', 'date', 'scalar')] },
      { inputs: [], outputs: [slot('', 'date', 'scalar')] },
    );
    expect(switched.outputs).toEqual([slot('', 'date', 'scalar')]);
  });
});
