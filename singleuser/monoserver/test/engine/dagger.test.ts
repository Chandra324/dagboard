// Ports of dagger's 29 unit tests: dagengine/dagutils_test.go, engine_test.go and
// pbutils_test.go, and handler/functions_test.go, handler_results_test.go and handler_test.go.

import { create, fromJson, toBinary, toJson } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import {
  NodeLogEntry_Stream, NodeLogEntrySchema, NodeResultsSchema, type ComputeRequest, type DAGJson, type NodeLogEntry, type NodeResults,
} from '@microquant/contracts/shared/dag';
import { FunctionResponseSchema, LogEntry_LogType, LogEntrySchema, type LogEntry } from '@microquant/contracts/shared/faasd';
import { DataTypeSchema, ScalarType } from '@microquant/contracts/shared/type_system';
import { ValueMapSchema, ValueSchema, type ArrayJson, type Value, type ValueJson } from '@microquant/contracts/shared/wire_types';
import { describe, expect, it } from 'vitest';
import { DagService, Engine, findCycles, NodeErr } from '../../src/engine/index.ts';
import { findUnblockedNodes, READY, SUCCESS, type NodeStatus } from '../../src/engine/engine.ts';
import { MAX_NODE_LOG_SIZE, nodeLogs } from '../../src/engine/functions.ts';
import { adjacencyList, adjacencyStructure, arcsNodes, findAncestors, findCycles as cyclesOf, findDescendants, type IntArc } from '../../src/engine/graph.ts';
import { compatibleValueDataType, valueDataType } from '../../src/engine/typecheck.ts';
import { arc, brickMeta, dag, fn, request, scalars, t, v, vm, vmJson, widget } from './builders.ts';
import { FakeExecutor, type FakeFunction } from './fake-executor.ts';

// Results by node id, as protojson
async function computeById(engine: Engine, req: ComputeRequest): Promise<Record<number, unknown>> {
  const results: Record<number, unknown> = {};
  for await (const nr of engine.compute(req)) {
    results[nr.id] = toJson(NodeResultsSchema, nr);
  }
  return results;
}

const ints = (values: Record<string, number>) => vm(Object.fromEntries(Object.entries(values).map(([k, x]) => [k, v.int(x)])));
// As toJson writes them, without the default name ""
const intsJson = (values: Record<string, number>) => toJson(ValueMapSchema, ints(values));
const num = (x: unknown): number => Number(x);

// An engine whose DAGs have no function nodes
const widgetEngine = new Engine({ executor: new FakeExecutor(), parallelization: 10 });

const mockNodes = (...ids: number[]): DAGJson['nodes'] => Object.fromEntries(ids.map((id) => [id, {}]));

const parentErr = { code: 'PARENT_ERROR' };

describe('dagengine/dagutils_test.go', () => {
  it('TestFindCycle', () => {
    const chk = (arcs: IntArc[], expected: number[][]) => expect(cyclesOf(arcs)).toEqual(expected);
    chk([[0, 1], [1, 2], [2, 0], [1, 4], [2, 3], [3, 2], [0, 4]], [[0, 1, 2], [2, 3]]);
    chk([[0, 1], [1, 2], [2, 1]], [[1, 2]]);
    chk([[0, 1], [1, 2], [2, 3], [1, 3]], []);
    chk([[1, 1]], [[1]]);
  });

  it('TestFindAnchestors', () => {
    const chk = (arcs: IntArc[], leafs: number[], expected: number[]) =>
      expect(findAncestors(adjacencyList(arcs, false), leafs)).toEqual(expected);
    chk([[0, 1], [1, 2], [1, 4], [2, 3]], [2, 4], [0, 1]);
    chk([[0, 1], [1, 2], [1, 4], [2, 3], [0, 4]], [3], [0, 1, 2]);
  });

  it('TestAdjacencyList', () => {
    const arcs: IntArc[] = [[0, 1], [1, 2], [0, 3], [2, 3]];
    expect(adjacencyList(arcs, true)).toEqual(new Map([[0, [1, 3]], [1, [2]], [2, [3]]]));
    expect(adjacencyList(arcs, false)).toEqual(new Map([[1, [0]], [2, [1]], [3, [0, 2]]]));
  });

  it('TestFindDescendants', () => {
    const children = adjacencyList([[0, 1], [1, 2], [0, 3], [2, 3]], true);
    expect(findDescendants(children, [1])).toEqual([2, 3]);
    expect(findDescendants(children, [2, 3])).toEqual([3]);
  });

  it('TestFindUnblockedNodes', () => {
    const chk = (arcs: IntArc[], visited: number[], expected: number[]) => {
      const nodes = arcsNodes(arcs);
      const status = new Map<number, NodeStatus>(nodes.map((n) => [n, visited.includes(n) ? SUCCESS : READY]));
      expect(findUnblockedNodes(status, [], adjacencyStructure(arcs, nodes).parents)).toEqual(expected);
    };
    chk([[0, 1], [1, 2], [4, 3], [5, 2]], [], [0, 4, 5]);
    chk([[0, 1], [1, 2], [0, 3], [3, 2]], [], [0]);
    chk([[0, 1], [1, 2], [0, 3], [3, 2]], [0], [1, 3]);
    chk([[0, 1], [1, 2], [0, 3], [3, 2]], [0, 1, 3], [2]);
  });
});

describe('dagengine/engine_test.go', () => {
  it('TestCycles', () => {
    const cycles = findCycles(dag({
      nodes: mockNodes(1, 2, 3, 4),
      arcs: [arc(1, '', 2, ''), arc(2, '', 3, ''), arc(3, '', 4, 'a'), arc(3, '', 1, ''), arc(1, '', 4, 'b')],
    }));
    expect(cycles.items.map((c) => c.items)).toEqual([[1, 2, 3]]);
  });

  it('TestValidate', () => {
    const bad = widgetEngine.validate(dag({
      nodes: mockNodes(1, 2, 3, 4),
      arcs: [arc(1, '', 2, ''), arc(2, '', 3, ''), arc(3, '', 4, 'a'), arc(3, '', 1, ''), arc(1, '', 4, 'a'), arc(1, '', 5, '')],
    }));
    const cycleErr = new NodeErr('CYCLE').withJsonDetails('nodes', [1, 2, 3]).wire;
    expect(bad).toEqual(new Map([
      [1, cycleErr],
      [2, cycleErr],
      [3, cycleErr],
      [4, new NodeErr('INCOMPATIBLE_INPUT', 'Multiple incoming arcs').withJsonDetails('slot', 'a').wire],
      [5, new NodeErr('MISSING_NODE', 'Arc with non-existing node').wire],
    ]));
  });

  it('TestValidateScalarIntoMultimap', () => {
    const bad = widgetEngine.validate(dag({
      nodes: { 1: widget({}, { o: t.int }), 2: widget({ i: t.multimap }, {}) },
      arcs: [arc(1, 'o', 2, 'i')],
    }));
    expect(bad.size).toBe(0);
  });

  it('TestComputeOutputFixtureWithoutItems', async () => {
    for (const fixture of [{}, { items: [] }]) {
      const results = await computeById(widgetEngine, request({
        dag: { nodes: { 1: widget({}, { x: t.int }), 2: widget({ x: t.int }, {}) }, arcs: [arc(1, 'x', 2, 'x')] },
        outputFixtures: { 1: fixture },
      }));
      expect(results).toEqual({
        1: { id: 1, results: {} },
        2: { id: 2, error: { code: 'MISSING_PARENT_OUTPUT', details: { source: '1', source_key: 'x', input_key: 'x' } } },
      });
    }
  });

  it('TestComputeMultimapIntoScalar', async () => {
    // A multimap with values, and one with no values set
    for (const value of [{ multimap: { floats: { items: [{ name: 'a', value: 1 }] } } }, { multimap: {} }] as ValueJson[]) {
      const fixture = vmJson({ o: value });
      const results = await computeById(widgetEngine, request({
        dag: { nodes: { 1: widget({}, { o: t.multimap }), 2: widget({ i: t.int }, {}) }, arcs: [arc(1, 'o', 2, 'i')] },
        outputFixtures: { 1: fixture },
      }));
      expect(results).toEqual({
        1: { id: 1, results: toJson(ValueMapSchema, vm({ o: value })) },
        2: { id: 2, inputs: toJson(ValueMapSchema, vm({ i: value })), results: {} },
      });
    }
  });

  it('TestComputeRunsFunctions', async () => {
    const executor = new FakeExecutor({
      double: {
        metadata: brickMeta({ x: t.int }, { '': t.int }),
        run: (inputs) => ({ union: { case: 'outputs', value: ints({ '': 2 * num(scalars(inputs).x) }) } }),
      },
    });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: {
        nodes: { 1: widget({}, { x: t.int }), 2: fn('double', { x: t.int }, { '': t.int }), 3: widget({ z: t.int }, {}) },
        arcs: [arc(1, 'x', 2, 'x'), arc(2, '', 3, 'z')],
      },
      outputFixtures: { 1: intsJson({ x: 3 }) },
    }));
    expect(results).toEqual({
      1: { id: 1, results: intsJson({ x: 3 }) },
      2: { id: 2, inputs: intsJson({ x: 3 }), results: intsJson({ '': 6 }) },
      3: { id: 3, inputs: intsJson({ z: 6 }), results: {} },
    });
    expect(executor.inputs('double').map(scalars)).toEqual([{ x: '3' }]);
  });

  // A function's input slots, data types and defaults come from its metadata, and only the
  // fixtures from its node in the DAG
  it('TestComputeUsesFunctionMetadata', async () => {
    const executor = new FakeExecutor({
      sum: {
        metadata: brickMeta({ x: t.int, y: { type: t.int, default: v.int(1) }, z: { type: t.int, default: v.int(10) } }, { '': t.int }),
        run: (inputs) => ({ union: { case: 'outputs', value: ints({ '': Object.values(scalars(inputs)).reduce((a: number, x) => a + num(x), 0) }) } }),
      },
    });
    const node = fn('sum', { x: { type: t.str, fixture: v.int(2) }, y: { type: t.int, default: v.int(100) } }, { '': t.int });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({ dag: { nodes: { 1: node } } }));
    expect(results[1]).toEqual({ id: 1, inputs: intsJson({ x: 2, y: 1, z: 10 }), results: intsJson({ '': 13 }) });
    expect(executor.inputs('sum').map(scalars)).toEqual([{ x: '2', y: '1', z: '10' }]);
  });

  // A function that has no metadata runs with no inputs
  it('TestComputeWithoutMetadata', async () => {
    const executor = new FakeExecutor({ anon: { run: () => ({ union: { case: 'outputs', value: ints({ '': 1 }) } }) } });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: { nodes: { 1: widget({}, { x: t.int }), 2: fn('anon', { x: t.int }, { '': t.int }) }, arcs: [arc(1, 'x', 2, 'x')] },
      outputFixtures: { 1: intsJson({ x: 3 }) },
    }));
    expect(results).toEqual({ 1: { id: 1, results: intsJson({ x: 3 }) }, 2: { id: 2, results: intsJson({ '': 1 }) } });
    expect(executor.inputs('anon')).toEqual([undefined]);
  });

  // A function's error is its node's error, without inputs, and its descendants fail
  it('TestComputeFunctionError', async () => {
    const executor = new FakeExecutor({
      fail: { metadata: brickMeta({}, { '': t.int }), run: () => ({ union: { case: 'error', value: { message: 'boom' } } }) },
    });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: {
        nodes: { 1: fn('fail', {}, { '': t.int }), 2: widget({ x: t.int }, { o: t.int }), 3: widget({ z: t.int }, {}) },
        arcs: [arc(1, '', 2, 'x'), arc(2, 'o', 3, 'z')],
      },
    }));
    expect(results).toEqual({
      1: { id: 1, error: { code: 'COMPUTATION_ERROR', message: 'boom' } },
      2: { id: 2, error: parentErr },
      3: { id: 3, error: parentErr },
    });
  });

  // A function's logs are in its node's results, whether it fails or not
  it('TestComputeFunctionLogs', async () => {
    const logs = [{ message: 'loading' }, { type: LogEntry_LogType.STDERR, message: 'deprecated' }];
    const executor = new FakeExecutor({
      double: {
        metadata: brickMeta({ x: t.int }, { '': t.int }),
        run: (inputs) => ({ logs, union: { case: 'outputs', value: ints({ '': 2 * num(scalars(inputs).x) }) } }),
      },
      fail: { metadata: brickMeta({ x: t.int }, { '': t.int }), run: () => ({ logs, union: { case: 'error', value: { message: 'boom' } } }) },
    });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: {
        nodes: { 1: widget({}, { x: t.int }), 2: fn('double', { x: t.int }, { '': t.int }), 3: fn('fail', { x: t.int }, { '': t.int }) },
        arcs: [arc(1, 'x', 2, 'x'), arc(1, 'x', 3, 'x')],
      },
      outputFixtures: { 1: intsJson({ x: 3 }) },
    }));
    const logsJson = [{ message: 'loading' }, { type: 'STDERR', message: 'deprecated' }];
    expect(results).toEqual({
      1: { id: 1, results: intsJson({ x: 3 }) },
      2: { id: 2, inputs: intsJson({ x: 3 }), results: intsJson({ '': 6 }), logs: logsJson },
      3: { id: 3, error: { code: 'COMPUTATION_ERROR', message: 'boom' }, logs: logsJson },
    });
  });

  // A function node with an output fixture returns it, and its function doesn't run
  it('TestComputeOutputFixtureSkipsFunction', async () => {
    const executor = new FakeExecutor({ f: { metadata: brickMeta({}, { '': t.int }), run: () => ({ union: { case: 'outputs', value: ints({ '': 0 }) } }) } });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: { nodes: { 1: fn('f', {}, { '': t.int }), 2: widget({ x: t.int }, {}) }, arcs: [arc(1, '', 2, 'x')] },
      outputFixtures: { 1: intsJson({ '': 7 }) },
    }));
    expect(results).toEqual({ 1: { id: 1, results: intsJson({ '': 7 }) }, 2: { id: 2, inputs: intsJson({ x: 7 }), results: {} } });
    expect(executor.calls).toEqual([]);
  });

  // With output nodes, only they and their ancestors are computed: a child of an output node, a
  // node with an input fixture and an island outside the scope aren't. The engine sends every
  // computed node's results: the service keeps the output nodes'.
  it('TestComputeOutputNodes', async () => {
    const inc: FakeFunction = {
      metadata: brickMeta({ x: t.int }, { '': t.int }),
      run: (inputs) => ({ union: { case: 'outputs', value: ints({ '': num(scalars(inputs).x) + 1 }) } }),
    };
    const executor = new FakeExecutor({ inc, child: inc, other: inc });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: {
        nodes: {
          1: widget({}, { x: t.int }),
          2: fn('inc', { x: t.int }, { '': t.int }),
          3: fn('other', { x: { type: t.int, fixture: v.int(1) } }, { '': t.int }),
          4: fn('child', { x: t.int }, { '': t.int }),
          5: widget({}, { x: t.int }),
        },
        arcs: [arc(1, 'x', 2, 'x'), arc(2, '', 4, 'x')],
      },
      outputNodes: [2],
      outputFixtures: { 1: intsJson({ x: 3 }), 5: intsJson({ x: 5 }) },
    }));
    expect(results).toEqual({ 1: { id: 1, results: intsJson({ x: 3 }) }, 2: { id: 2, inputs: intsJson({ x: 3 }), results: intsJson({ '': 4 }) } });
    expect(executor.inputs('other')).toEqual([]);
    expect(executor.inputs('child')).toEqual([]);
  });

  // With output nodes, a failed node's descendants in the scope get a PARENT_ERROR, and those
  // outside it get nothing. A validation error is returned for any node, in the scope or not.
  it('TestComputeOutputNodesErrors', async () => {
    const executor = new FakeExecutor({
      fail: { metadata: brickMeta({}, { '': t.int }), run: () => ({ union: { case: 'error', value: { message: 'boom' } } }) },
    });
    const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
      dag: {
        nodes: { 1: fn('fail', {}, { '': t.int }), 2: widget({ x: t.int }, {}), 3: widget({ x: t.int }, {}), 4: widget({}, { x: t.int }), 5: widget({ x: t.int }, {}) },
        arcs: [arc(1, '', 2, 'x'), arc(1, '', 3, 'x'), arc(4, 'missing', 5, 'x')],
      },
      outputNodes: [2],
    }));
    expect(results).toEqual({
      1: { id: 1, error: { code: 'COMPUTATION_ERROR', message: 'boom' } },
      2: { id: 2, error: parentErr },
      4: { id: 4, error: { code: 'MISSING_OUTPUT', message: 'Arc with non-existing source slot', details: { slot: '"missing"' } } },
    });
  });

  // No more functions run at once than the parallelization, which is at least 1
  it('TestComputeParallelization', async () => {
    for (const parallelization of [0, 1, 2, 4]) {
      const executor = new FakeExecutor({ slow: { metadata: brickMeta({ x: t.int }, { '': t.int }), run: (inputs) => ({ union: { case: 'outputs', value: inputs! } }) } });
      executor.delay = 10;
      const nodes: DAGJson['nodes'] = { 0: widget({}, { x: t.int }) };
      const arcs = [];
      for (let nid = 1; nid <= 8; nid++) {
        nodes[nid] = fn('slow', { x: t.int }, { '': t.int });
        arcs.push(arc(0, 'x', nid, 'x'));
      }
      const results: NodeResults[] = [];
      for await (const nr of new Engine({ executor, parallelization }).compute(request({ dag: { nodes, arcs }, outputFixtures: { 0: intsJson({ x: 1 }) } }))) {
        results.push(nr);
      }
      expect(results, `parallelization ${parallelization}`).toHaveLength(9);
      expect(executor.inputs('slow'), `parallelization ${parallelization}`).toHaveLength(8);
      expect(executor.maxRunning, `parallelization ${parallelization}`).toBeLessThanOrEqual(Math.max(parallelization, 1));
    }
  });
});

// A widget feeding a function node, with the brick answering resp
async function computeWithBrick(run: FakeFunction['run']): Promise<unknown> {
  const executor = new FakeExecutor({ f: { metadata: brickMeta({}, {}), run } });
  const results = await computeById(new Engine({ executor, parallelization: 10 }), request({
    dag: { nodes: { 1: widget({}, { x: t.int }), 2: fn('f', { x: t.int }, { '': t.int }) }, arcs: [arc(1, 'x', 2, 'x')] },
  }));
  return results[2];
}

const testTime = timestampFromDate(new Date(Date.UTC(2026, 9, 18, 1, 2, 3)));
const brickLogs = [
  create(LogEntrySchema, { timestamp: testTime, type: LogEntry_LogType.STDOUT, message: 'loading' }),
  create(LogEntrySchema, { timestamp: testTime, type: LogEntry_LogType.STDERR, message: 'deprecated' }),
];
const nodeLogsJson = [
  { timestamp: '2026-10-18T01:02:03Z', message: 'loading' },
  { timestamp: '2026-10-18T01:02:03Z', type: 'STDERR', message: 'deprecated' },
];

// An entry's encoded size, the same for both messages
const entrySize = (entry: LogEntry | NodeLogEntry): number =>
  entry.$typeName === 'mq.faasd.LogEntry' ? toBinary(LogEntrySchema, entry).length : toBinary(NodeLogEntrySchema, entry).length;
const logsSize = (logs: NodeLogEntry[]): number => logs.reduce((size, entry) => size + entrySize(entry), 0);

describe('dagengine/pbutils_test.go', () => {
  const series = (values: ArrayJson): Value => fromJson(ValueSchema, { series: { values } });

  it('TestPbArrayDataType', () => {
    const chk = (values: ArrayJson, expected: ScalarType) => {
      const dt = valueDataType(series(values));
      expect(dt?.union.case === 'series' && dt.union.value.values).toBe(expected);
    };
    chk({ floats: { items: [0.5] } }, ScalarType.FLOAT);
    chk({ doubles: { items: [0.1] } }, ScalarType.FLOAT);
    chk({ strings: { items: ['a'] } }, ScalarType.STRING);
    chk({ ints: { items: ['1'] } }, ScalarType.INT);
    chk({ bools: { items: [true] } }, ScalarType.BOOL);
    chk({ timestamps: {} }, ScalarType.TIMESTAMP);
    chk({ bytes: {} }, ScalarType.BYTES);
    chk({}, ScalarType.UNKNOWN);
  });

  // A series of doubles fits a FLOAT series slot with optimistic typing off, as floats does
  it('TestDoublesSeriesIntoFloatSlot', () => {
    const slot = fromJson(DataTypeSchema, t.series);
    expect(compatibleValueDataType(series({ floats: { items: [0.5] } }), slot, false)).toBe(true);
    expect(compatibleValueDataType(series({ doubles: { items: [0.1] } }), slot, false)).toBe(true);
  });
});

describe('handler/functions_test.go', () => {
  it('TestComputeFunctionLogs', async () => {
    const outputs = ints({ '': 4 });
    expect(await computeWithBrick(() => ({ logs: brickLogs, union: { case: 'outputs', value: outputs } })))
      .toEqual({ id: 2, results: intsJson({ '': 4 }), logs: nodeLogsJson });
  });

  it('TestComputeFunctionErrorDetails', async () => {
    const details = { stacktrace: 'Traceback (most recent call last):\nValueError: bad\n', error_on_line: '3' };
    expect(await computeWithBrick(() => ({
      logs: brickLogs,
      union: { case: 'error', value: { code: '2', message: 'ValueError: bad (line 3 in f)', details } },
    }))).toEqual({ id: 2, error: { code: 'COMPUTATION_ERROR', message: 'ValueError: bad (line 3 in f)', details }, logs: nodeLogsJson });
  });

  it('TestNodeLogsKeepsNewestEntries', () => {
    const entries: LogEntry[] = Array.from({ length: 10000 }, (_, i) => create(LogEntrySchema, { timestamp: testTime, message: `line ${i}` }));
    const logs = nodeLogs(entries);
    const leftOut = /^\[(\d+) earlier log entries left out\]$/.exec(logs[0].message);
    expect(leftOut, logs[0].message).not.toBeNull();
    const n = Number(leftOut![1]);
    const kept = logs.slice(1);
    expect(n + kept.length).toBe(entries.length);
    expect(kept[0].message).toBe(entries[n].message);
    expect(kept.at(-1)!.message).toBe('line 9999');
    expect(logsSize(kept)).toBeLessThanOrEqual(MAX_NODE_LOG_SIZE);
    expect(logsSize(kept) + entrySize(entries[n - 1])).toBeGreaterThan(MAX_NODE_LOG_SIZE);
  });

  it('TestNodeLogsCutsLongEntry', () => {
    const long = 'é'.repeat(MAX_NODE_LOG_SIZE) + 'end';
    const older = create(LogEntrySchema, { timestamp: testTime, message: 'older' });
    const longEntry = create(LogEntrySchema, { timestamp: testTime, type: LogEntry_LogType.STDERR, message: long });
    for (const entries of [[longEntry], [older, longEntry]]) {
      const logs = nodeLogs(entries);
      const last = logs.at(-1)!;
      expect(last.message.startsWith('...')).toBe(true);
      expect(last.message.endsWith('end')).toBe(true);
      expect(last.message).not.toContain('�');
      expect(last.type).toBe(NodeLogEntry_Stream.STDERR);
      expect(entrySize(last)).toBeLessThanOrEqual(MAX_NODE_LOG_SIZE);
      if (entries.length === 2) {
        expect(logs).toHaveLength(2);
        expect(logs[0].message).toBe('[1 earlier log entries left out]');
      } else {
        expect(logs).toHaveLength(1);
      }
    }
  });

  it('TestNodeLogsNone', () => {
    expect(nodeLogs([])).toEqual([]);
  });
});

describe('handler/handler_results_test.go', () => {
  // Compute's error codes by node id ("" for results)
  async function codes(req: ComputeRequest): Promise<Record<number, string>> {
    const resp = await new DagService({ executor: new FakeExecutor(), parallelization: 10 }).compute(req);
    return Object.fromEntries(resp.results.map((nr) => [nr.id, nr.output.case === 'error' ? nr.output.value.code : '']));
  }

  // Requests with errors for nodes the DAG lacks, so with more results than nodes
  it('TestComputeMoreResultsThanNodes', async () => {
    const fixture = intsJson({ x: 4 });
    const chain = (): DAGJson => ({ nodes: { 1: widget({}, { x: t.int }), 2: widget({ x: t.int }, {}) }, arcs: [arc(1, 'x', 2, 'x')] });

    // An output node the DAG lacks
    expect(await codes(request({ dag: chain(), outputNodes: [2, 99], outputFixtures: { 1: fixture } })))
      .toEqual({ 2: '', 99: 'MISSING_NODE' });

    // An arc from a node the DAG lacks
    expect(await codes(request({ dag: { nodes: { 1: widget({ x: t.int }, {}) }, arcs: [arc(99, 'x', 1, 'x')] } })))
      .toEqual({ 1: 'PARENT_ERROR', 99: 'MISSING_NODE' });

    // An output fixture by alias whose node the DAG lacks
    expect(await codes(request({
      dag: { ...chain(), outputSlotAliases: { gone: { nodeId: 9, slotKey: 'x' } } },
      outputFixtures: { [-1]: vmJson({ gone: v.int(4) }), 1: fixture },
    }))).toEqual({ 1: '', 2: '', 9: 'INCOMPATIBLE_FIXTURE' });
  });

  it('TestComputeAsyncStreamsEachResult', async () => {
    let release = (): void => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const executor = new FakeExecutor({ f: { metadata: brickMeta({}, {}) } });
    executor.compute = async (functionId) => {
      await released;
      return create(FunctionResponseSchema, { functionId });
    };
    const stream = new DagService({ executor, parallelization: 10 }).computeAsync(request({
      dag: { nodes: { 1: widget({}, { x: t.int }), 2: fn('f', { x: t.int }, { '': t.int }) }, arcs: [arc(1, 'x', 2, 'x')] },
    }));
    const first = (await stream.next()).value!;
    expect(first.uuidOrResults.case === 'computationUuid' && first.uuidOrResults.value).toBeTruthy();
    // Node 1 arrives while node 2 is still computing
    const second = (await stream.next()).value!;
    expect(second.uuidOrResults.case === 'results' && second.uuidOrResults.value.id).toBe(1);
    release();
    const third = (await stream.next()).value!;
    expect(third.uuidOrResults.case === 'results' && third.uuidOrResults.value.id).toBe(2);
    expect((await stream.next()).done).toBe(true);
  });
});

// dagger's handler tests use a faasd address with nothing listening, so every brick call fails.
describe('handler/handler_test.go', () => {
  const svc = new DagService({ executor: new FakeExecutor(), parallelization: 10 });

  it('TestCompute', async () => {
    const dagJson: DAGJson = {
      nodes: {
        3: fn('', { x: t.int, y: t.int }, { '': t.int }),
        4: fn('', { x: t.int }, { '': t.int }),
        5: widget({ z: t.int }, { selection: t.str }),
        6: fn('', { x: t.int, y: t.int }, { '': t.int }),
      },
      arcs: [arc(3, '', 4, 'x'), arc(4, '', 5, 'z')],
    };
    expect((await svc.compute(request({ dag: dagJson }))).results).toHaveLength(4);
  });

  it('TestComputeWidgetWithFixture', async () => {
    const dagJson: DAGJson = {
      nodes: { 3: widget({ x: t.int, y: t.int }, { '': t.int }), 4: fn('', { x: t.int }, { '': t.int }), 6: widget({ z: t.int }, {}) },
      arcs: [arc(3, '', 4, 'x'), arc(4, '', 6, 'z')],
    };
    expect((await svc.compute(request({ dag: dagJson }))).results).toHaveLength(3);
    const island: DAGJson = { nodes: { 1: widget({ z: t.str }, { selection: t.str }) }, arcs: [] };
    expect((await svc.compute(request({ dag: island }))).results).toHaveLength(1);
  });
});
