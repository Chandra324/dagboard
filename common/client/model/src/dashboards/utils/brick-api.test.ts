import type { DAGJson, NamedInputSpecJson } from '@microquant/contracts/shared/dag';
import type { FunctionMetadataJson, NamedDataTypeJson } from '@microquant/contracts/shared/faasd';
import { describe, expect, test } from 'vitest';

import type { FunctionNode, NodeType } from '../types/DashboardWrapper.ts';
import {
  brickSlots,
  compareSlots,
  dagFunctionNodes,
  outOfSyncNodes,
  releaseApiCheck,
  type ApiChanges,
} from './brick-api.ts';

// A brick's input and output as its metadata lists them: a float series, unless another scalar
// type is given, and with a default when one is given
function input(
  name: string,
  { scalar, defaultValue, fixture }: { scalar?: 'INT' | 'STRING'; defaultValue?: number | null; fixture?: number } = {},
): NamedInputSpecJson {
  const dataType = scalar ? { scalar } : { series: { container: 'SERIES' as const, values: 'FLOAT' as const } };
  const value = (v: number | null) => (v === null ? { none: {} } : { scalar: { int: String(v) } });
  return {
    name,
    spec: {
      dataType,
      ...(defaultValue !== undefined && { defaultValue: value(defaultValue) }),
      ...(fixture !== undefined && { fixture: value(fixture) }),
    },
  };
}

function output(name: string, scalar?: 'INT' | 'STRING'): NamedDataTypeJson {
  return {
    name,
    dataType: scalar ? { scalar } : { series: { container: 'SERIES', values: 'FLOAT' } },
  };
}

function metadata(inputs: NamedInputSpecJson[], outputs: NamedDataTypeJson[]): FunctionMetadataJson {
  return { inputs, outputs, doc: 'a brick' };
}

const FIT = metadata(
  [input('prices'), input('window', { scalar: 'INT', defaultValue: 20 })],
  [output('fit'), output('error', 'STRING')],
);

// A function node of brick `functionId`, taken from its metadata as the editor takes it
function node(functionId: string, brick: FunctionMetadataJson): FunctionNode {
  return { type: 'function', functionId, settings: [], ...brickSlots(brick) };
}

const NO_CHANGE: ApiChanges = { inputs: [], outputs: [] };

describe('outOfSyncNodes', () => {
  test('lists no node whose brick has the same API', () => {
    expect(outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': FIT })).toEqual({});
  });

  test("ignores the inputs' fixtures and the outputs' aliases, which are the dagboard's own", () => {
    const fit = node('_private/fit', FIT);
    const withFixture = {
      ...fit,
      inputs: fit.inputs.map((i) => ({ ...i, fixtureValue: 3 })),
      outputs: fit.outputs.map((o) => ({ ...o, alias: 'fitted' })),
    } as FunctionNode;
    const brickWithFixture = metadata([input('prices'), input('window', { scalar: 'INT', defaultValue: 20, fixture: 5 })], FIT.outputs!);
    expect(outOfSyncNodes({ 1: withFixture }, { '_private/fit': brickWithFixture })).toEqual({});
  });

  test('ignores widget nodes', () => {
    const widget = {
      type: 'input',
      subType: 'text',
      label: 'Text',
      inputs: [],
      outputs: [],
      settings: [],
    } as unknown as NodeType;
    expect(outOfSyncNodes({ 1: widget }, {})).toEqual({});
  });

  test('a brick that is missing', () => {
    expect(outOfSyncNodes({ 1: node('_private/fit', FIT), 2: node('_private/gone', FIT) }, { '_private/fit': FIT })).toEqual({
      2: { kind: 'missing', functionId: '_private/gone' },
    });
  });

  test("an added input, optional or required, with the brick's slots now", () => {
    for (const added of [input('alpha', { scalar: 'INT', defaultValue: 1 }), input('alpha', { scalar: 'INT' })]) {
      const brick = metadata([...FIT.inputs!, added], FIT.outputs!);
      expect(outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': brick })).toEqual({
        1: {
          kind: 'changed',
          functionId: '_private/fit',
          brick: brickSlots(brick),
          changes: {
            inputs: [{ name: 'alpha', kind: 'added', after: brickSlots(brick).inputs[2] }],
            outputs: [],
          },
        },
      });
    }
  });

  test('a removed input', () => {
    const brick = metadata([input('prices')], FIT.outputs!);
    const sync = outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': brick });
    expect(sync[1]).toMatchObject({
      kind: 'changed',
      changes: { inputs: [{ name: 'window', kind: 'removed', before: { name: 'window', type: 'int' } }], outputs: [] },
    });
  });

  test("a retyped input: its type or its container", () => {
    const retyped = metadata([input('prices'), input('window', { scalar: 'STRING', defaultValue: 20 })], FIT.outputs!);
    const rescoped = metadata(
      [{ name: 'prices', spec: { dataType: { scalar: 'FLOAT' } } }, FIT.inputs![1]!],
      FIT.outputs!,
    );
    for (const [brick, name] of [[retyped, 'window'], [rescoped, 'prices']] as const) {
      const sync = outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': brick });
      expect(sync[1]).toMatchObject({ kind: 'changed', changes: { inputs: [{ name, kind: 'retyped' }], outputs: [] } });
    }
  });

  test("an input's default changed, or the inputs' order", () => {
    const defaulted = metadata([input('prices'), input('window', { scalar: 'INT', defaultValue: 50 })], FIT.outputs!);
    expect(outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': defaulted })[1]).toMatchObject({
      changes: { inputs: [{ name: 'window', kind: 'default', before: { defaultValue: 20 }, after: { defaultValue: 50 } }] },
    });
    const swapped = metadata([FIT.inputs![1]!, FIT.inputs![0]!], FIT.outputs!);
    expect(outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': swapped })[1]).toMatchObject({
      changes: {
        inputs: [
          { name: 'window', kind: 'moved' },
          { name: 'prices', kind: 'moved' },
        ],
      },
    });
  });

  test('a changed output: added, removed or retyped', () => {
    const brick = metadata(FIT.inputs!, [output('fit', 'INT'), output('residuals')]);
    const sync = outOfSyncNodes({ 1: node('_private/fit', FIT) }, { '_private/fit': brick });
    expect(sync[1]).toMatchObject({
      kind: 'changed',
      changes: {
        inputs: [],
        outputs: [
          { name: 'fit', kind: 'retyped', before: { type: 'float', container: 'series' }, after: { type: 'int', container: 'scalar' } },
          { name: 'residuals', kind: 'added' },
          { name: 'error', kind: 'removed' },
        ],
      },
    });
  });
});

describe('dagFunctionNodes', () => {
  // A DAG as a dagboard's JSON holds it: a function node of FIT, wired as its metadata lists its
  // slots, and a widget node
  const dag: DAGJson = {
    nodes: {
      '3': {
        function: {
          functionId: '_private/fit',
          inputs: FIT.inputs,
          outputs: FIT.outputs!.map(({ name, dataType }) => ({ name, spec: { dataType } })),
        },
      },
      '4': { widget: { inputs: [], outputs: [] } },
    },
  };

  test('takes the function nodes, with their slots as the editor holds them', () => {
    const nodes = dagFunctionNodes(dag);
    expect(Object.keys(nodes)).toEqual(['3']);
    expect(nodes[3]).toEqual(node('_private/fit', FIT));
    expect(dagFunctionNodes(undefined)).toEqual({});
  });

  test('gives outOfSyncNodes what a brick that lost an input puts out of sync', () => {
    expect(outOfSyncNodes(dagFunctionNodes(dag), { '_private/fit': FIT })).toEqual({});
    const noWindow = metadata([input('prices')], FIT.outputs!);
    expect(outOfSyncNodes(dagFunctionNodes(dag), { '_private/fit': noWindow })[3]).toMatchObject({
      kind: 'changed',
      changes: { inputs: [{ name: 'window', kind: 'removed' }], outputs: [] },
    });
  });
});

describe('brickSlots', () => {
  test("doesn't read the fixtures, so one the model can't convert doesn't fail", () => {
    // A dataframe whose row index has no values, which protobuf's JSON leaves out
    const fixture = {
      dataframe: {
        rowsIndex: { dimensions: [{ size: 1, name: '' }] },
        colsIndex: { dimensions: [{ values: { strings: { items: ['team'] } }, size: 1, name: '' }] },
        arrays: [{ strings: { items: ['Arsenal FC'] } }],
      },
    };
    const table: NamedInputSpecJson = { name: 'table', spec: { dataType: { dataframe: {} }, fixture } };
    expect(brickSlots(metadata([table, input('window', { scalar: 'INT', fixture: 5 })], [])).inputs).toEqual([
      { name: 'table', type: 'unknown', container: 'dataframe', defaultValue: undefined, fixtureValue: undefined },
      { name: 'window', type: 'int', container: 'scalar', defaultValue: undefined, fixtureValue: undefined },
    ]);
  });
});

describe('compareSlots', () => {
  test("in the order of the slots after, then the removed ones, and an added slot isn't a move", () => {
    const before = brickSlots(metadata([input('a'), input('b'), input('c')], []));
    const after = brickSlots(metadata([input('x'), input('a'), input('c', { scalar: 'INT' })], []));
    expect(compareSlots(before, after).inputs.map(({ name, kind }) => [name, kind])).toEqual([
      ['x', 'added'],
      ['c', 'retyped'],
      ['b', 'removed'],
    ]);
  });
});

describe('releaseApiCheck', () => {
  test('the same API', () => {
    expect(releaseApiCheck(FIT, FIT)).toEqual({ apiChanged: false, removed: false, breaking: NO_CHANGE, compatible: NO_CHANGE });
  });

  test("an added optional input doesn't change it, a default of None included", () => {
    for (const added of [input('alpha', { scalar: 'INT', defaultValue: 1 }), input('alpha', { defaultValue: null })]) {
      const check = releaseApiCheck(FIT, metadata([...FIT.inputs!, added], FIT.outputs!));
      expect(check).toMatchObject({ apiChanged: false, breaking: NO_CHANGE, compatible: { inputs: [{ name: 'alpha', kind: 'added' }] } });
    }
  });

  test('an added required input changes it', () => {
    const check = releaseApiCheck(FIT, metadata([...FIT.inputs!, input('alpha')], FIT.outputs!));
    expect(check).toMatchObject({ apiChanged: true, breaking: { inputs: [{ name: 'alpha', kind: 'added' }] }, compatible: NO_CHANGE });
  });

  test('a removed or retyped input changes it', () => {
    expect(releaseApiCheck(FIT, metadata([input('prices')], FIT.outputs!))).toMatchObject({
      apiChanged: true,
      breaking: { inputs: [{ name: 'window', kind: 'removed' }] },
    });
    expect(releaseApiCheck(FIT, metadata([input('prices', { scalar: 'INT' }), FIT.inputs![1]!], FIT.outputs!))).toMatchObject({
      apiChanged: true,
      breaking: { inputs: [{ name: 'prices', kind: 'retyped' }] },
    });
  });

  test('a removed or retyped output changes it, an added one does not', () => {
    const check = releaseApiCheck(FIT, metadata(FIT.inputs!, [output('fit', 'INT'), output('residuals')]));
    expect(check).toMatchObject({
      apiChanged: true,
      breaking: {
        outputs: [
          { name: 'fit', kind: 'retyped' },
          { name: 'error', kind: 'removed' },
        ],
      },
      compatible: { outputs: [{ name: 'residuals', kind: 'added' }] },
    });
    expect(releaseApiCheck(FIT, metadata(FIT.inputs!, [...FIT.outputs!, output('residuals')])).apiChanged).toBe(false);
  });

  test("a changed default or order doesn't change it, and fixtures are ignored", () => {
    const after = metadata(
      [input('window', { scalar: 'INT', defaultValue: 50, fixture: 7 }), input('prices', { fixture: 1 })],
      FIT.outputs!,
    );
    const check = releaseApiCheck(FIT, after);
    expect(check.apiChanged).toBe(false);
    expect(check.compatible.inputs.map(({ name, kind }) => [name, kind])).toEqual([
      ['window', 'default'],
      ['prices', 'moved'],
    ]);
  });

  test('a brick that went away changes it', () => {
    expect(releaseApiCheck(FIT, undefined)).toMatchObject({
      apiChanged: true,
      removed: true,
      breaking: {
        inputs: [
          { name: 'prices', kind: 'removed' },
          { name: 'window', kind: 'removed' },
        ],
        outputs: [
          { name: 'fit', kind: 'removed' },
          { name: 'error', kind: 'removed' },
        ],
      },
    });
    expect(releaseApiCheck(metadata([], []), undefined).apiChanged).toBe(true);
  });
});
