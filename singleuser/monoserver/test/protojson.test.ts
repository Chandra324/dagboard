import { create, type JsonValue } from '@bufbuild/protobuf';
import { DAGSchema, NodeLogEntrySchema, NodeResultsSchema, StreamedNodeResultsSchema } from '@microquant/contracts/shared/dag';
import { ScalarSchema, ValueSchema } from '@microquant/contracts/shared/wire_types';
import { describe, expect, it } from 'vitest';
import { fromGatewayJson, toGatewayJson } from '../src/protojson.ts';

describe('the gateway JSON', () => {
  it('emits unpopulated fields, with null for an unset message', () => {
    const nr = create(NodeResultsSchema, { id: 1, output: { case: 'results', value: {} } });
    expect(toGatewayJson(NodeResultsSchema, nr)).toEqual({
      id: 1, inputs: null, results: { items: [] }, version: '', computationUuid: '', logs: [],
    });
  });

  it("doesn't emit an unset oneof", () => {
    expect(toGatewayJson(StreamedNodeResultsSchema, create(StreamedNodeResultsSchema))).toEqual({});
  });

  it('emits null for unset messages in lists and maps, and keeps well-known types whole', () => {
    const dag = fromGatewayJson(DAGSchema, {
      nodes: { 3: { widget: { inputs: [{ name: 'x' }] } } },
      arcs: [{ target: { nodeId: 3, slotKey: 'x' } }],
    });
    expect(toGatewayJson(DAGSchema, dag)).toEqual({
      nodes: { 3: { widget: { inputs: [{ name: 'x', spec: null }], outputs: [] } } },
      arcs: [{ source: null, target: { nodeId: 3, slotKey: 'x' } }],
      outputSlotAliases: {},
    });
    const logs = [
      create(NodeLogEntrySchema, { message: 'unset' }),
      create(NodeLogEntrySchema, { timestamp: { seconds: 1n, nanos: 0 }, message: 'set' }),
    ];
    expect(toGatewayJson(NodeLogEntrySchema, logs[0])).toEqual({ timestamp: null, type: 'STDOUT', message: 'unset' });
    expect(toGatewayJson(NodeLogEntrySchema, logs[1])).toEqual({ timestamp: '1970-01-01T00:00:01Z', type: 'STDOUT', message: 'set' });
  });

  it('writes int64 as a string and NaN as "NaN"', () => {
    expect(toGatewayJson(ScalarSchema, fromGatewayJson(ScalarSchema, { int: 9007199254740993n.toString() }))).toEqual({ int: '9007199254740993' });
    expect(toGatewayJson(ScalarSchema, create(ScalarSchema, { union: { case: 'float', value: NaN } }))).toEqual({ float: 'NaN' });
  });

  it('reads a field set to undefined as absent, and an undefined item of a list as null, as JSON sends them', () => {
    // As ui-core's DagboardProvider rebuilds a DAG for an input's change, over postMessage
    const spec = { dataType: { scalar: 'STRING' }, defaultValue: undefined, fixture: undefined };
    const dag = fromGatewayJson(DAGSchema, {
      nodes: { 3: { function: { functionId: 'f', inputs: [{ name: 'x', spec }] } } },
      arcs: [{ source: undefined, target: { nodeId: 3, slotKey: 'x' } }],
    } as unknown as JsonValue);
    const node = dag.nodes[3].union;
    const read = node.case === 'function' ? node.value.inputs[0].spec : undefined;
    expect([read?.dataType?.union.case, read?.defaultValue, read?.fixture]).toEqual(['scalar', undefined, undefined]);
    expect(dag.arcs[0].source).toBeUndefined();
    // As a null item does over HTTP
    expect(() => fromGatewayJson(ValueSchema, { series: { values: { strings: { items: ['a', undefined] } } } } as unknown as JsonValue)).toThrow(
      'list item must not be null',
    );
  });

  it('reads proto field names, and ignores unknown fields as the gateway does', () => {
    const dag = fromGatewayJson(DAGSchema, {
      nodes: { 1: { widget: { outputs: [{ name: 'x', spec: { alias: 'old', data_type: { scalar: 'FLOAT' } } }] } } },
      arcs: [{ source: { node_id: 1, slot_key: 'x' } }],
    });
    expect(dag.arcs[0].source?.slotKey).toBe('x');
    const node = dag.nodes[1].union;
    expect(node.case === 'widget' && node.value.outputs[0].spec?.dataType?.union.case).toBe('scalar');
  });
});
