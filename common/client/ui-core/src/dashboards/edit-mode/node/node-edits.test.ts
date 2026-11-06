import type {
  Edge,
  FunctionNode,
  NodeSlot,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { toDataType } from '@microquant/model/dashboards/utils/converters/data-type-converter';
import { toNamedInputSpec } from '@microquant/model/dashboards/utils/converters/named-input-spec-converter';
import { describe, expect, it } from 'vitest';

import {
  aliasedOutputs,
  errorsOfSyncedInputs,
  findEdgeActions,
  nodeAliasBySlotKey,
  withSyncedSlots,
} from './node-edits.ts';

const scalar = (name: string, extra: Partial<NamedVariable> = {}) =>
  ({ name, type: 'int', container: 'scalar', ...extra }) as NamedVariable;

const edge = (source: number, target: number, slot = 'x'): Edge => ({
  sourceNodeId: source,
  sourceVariableName: slot,
  targetNodeId: target,
  targetVariableName: slot,
});

// Node 1's output a is "price", and node 2's output b is "volume"
const NODE_ALIASES: Record<string, NodeSlot> = {
  price: { nodeId: 1, slotKey: 'a' },
  volume: { nodeId: 2, slotKey: 'b' },
};

describe('nodeAliasBySlotKey', () => {
  it("gives the node's aliases by slot, and not the other nodes'", () => {
    expect(nodeAliasBySlotKey(NODE_ALIASES, 1)).toEqual({ a: 'price' });
  });
});

describe('aliasedOutputs', () => {
  const outputs = [scalar('a'), scalar('c')];

  it("takes the editor's alias, else the dagboard's, else none", () => {
    const aliased = aliasedOutputs({
      outputs,
      overrides: { c: 'cost' },
      nodeAliases: NODE_ALIASES,
      nodeId: 1,
    });
    expect(aliased.map(({ alias, error }) => [alias, error])).toEqual([
      ['price', undefined],
      ['cost', undefined],
    ]);
  });

  it("flags an alias another node has, or an earlier output of the node's", () => {
    const aliased = aliasedOutputs({
      outputs: [...outputs, scalar('d')],
      overrides: { c: 'volume', d: 'price' },
      nodeAliases: NODE_ALIASES,
      nodeId: 1,
    });
    expect(aliased.map(({ error }) => error !== undefined)).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("allows an empty alias, which clears the output's", () => {
    const [aliased] = aliasedOutputs({
      outputs,
      overrides: { a: '' },
      nodeAliases: NODE_ALIASES,
      nodeId: 1,
    });
    expect(aliased).toMatchObject({ alias: '', error: undefined });
  });
});

describe('findEdgeActions', () => {
  it('removes the edges that went, then adds the new ones', () => {
    const kept = edge(1, 2);
    expect(
      findEdgeActions([edge(1, 3), kept], [kept, edge(4, 2), edge(4, 2)])
    ).toEqual([
      { action: 'remove', edge: edge(1, 3) },
      { action: 'add', edge: edge(4, 2) },
    ]);
  });

  it('changes nothing for the same edges in another order', () => {
    expect(
      findEdgeActions([edge(1, 2), edge(3, 2)], [edge(3, 2), edge(1, 2)])
    ).toEqual([]);
  });
});

describe('withSyncedSlots', () => {
  it("gives the node its brick's slots, keeping the fixed value of an input of the same name", () => {
    const node = {
      type: 'function',
      functionId: '_private/f',
      inputs: [scalar('n', { fixtureValue: 3 }), scalar('gone')],
      outputs: [scalar('old')],
      settings: [],
    } as unknown as FunctionNode;
    const synced = withSyncedSlots(
      node,
      [toNamedInputSpec(scalar('n')), toNamedInputSpec(scalar('m'))],
      [{ name: 'out', dataType: toDataType(scalar('out')) }]
    );
    expect(synced.functionId).toBe('_private/f');
    expect(synced.inputs).toMatchObject([
      { name: 'n', fixtureValue: 3 },
      { name: 'm', fixtureValue: undefined },
    ]);
    expect(synced.outputs).toMatchObject([{ name: 'out' }]);
  });

  it('drops the fixed value of an input whose type changed, which would be sent as the new type', () => {
    const node = {
      type: 'function',
      functionId: '_private/f',
      inputs: [
        scalar('n', { fixtureValue: 5 }),
        scalar('names', { type: 'str', container: 'array', fixtureValue: ['a'] }),
      ],
      outputs: [],
      settings: [],
    } as unknown as FunctionNode;
    const synced = withSyncedSlots(
      node,
      [
        toNamedInputSpec(scalar('n', { type: 'str' })),
        toNamedInputSpec(scalar('names', { type: 'str' })),
      ],
      []
    );
    expect(synced.inputs.map((input) => input.fixtureValue)).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('errorsOfSyncedInputs', () => {
  it('keeps the errors of the inputs that stay, and drops those of the inputs that went or changed type', () => {
    expect(
      errorsOfSyncedInputs(
        { kept: 'bad', gone: 'bad', retyped: 'bad', fine: null },
        [scalar('kept'), scalar('gone'), scalar('retyped'), scalar('fine')],
        [scalar('kept'), scalar('retyped', { type: 'str' }), scalar('fine')]
      )
    ).toEqual({ kept: 'bad', fine: null });
  });
});
