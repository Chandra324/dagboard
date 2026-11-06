// Shorthands for building DAGs, values and brick metadata in tests, like dagger's
// dagengine/dagtest. They build protojson, which fromJson turns into messages.

import { fromJson } from '@bufbuild/protobuf';
import {
  ComputeRequestSchema, DAGSchema, type ArcJson, type ComputeRequest, type ComputeRequestJson, type DAG, type DAGJson,
  type NamedInputSpecJson, type NamedOutputSpecJson, type NodeJson,
} from '@microquant/contracts/shared/dag';
import { FunctionMetadataSchema, type FunctionMetadata } from '@microquant/contracts/shared/faasd';
import type { DataTypeJson } from '@microquant/contracts/shared/type_system';
import { ValueMapSchema, type ValueJson, type ValueMap, type ValueMapJson } from '@microquant/contracts/shared/wire_types';

export const t = {
  float: { scalar: 'FLOAT' },
  int: { scalar: 'INT' },
  str: { scalar: 'STRING' },
  series: { series: { index: [], values: 'FLOAT', container: 'SERIES' } },
  multimap: { multimap: { values: 'FLOAT' } },
} satisfies Record<string, DataTypeJson>;

export const v = {
  float: (x: number): ValueJson => ({ scalar: { float: x } }),
  int: (x: number): ValueJson => ({ scalar: { int: String(x) } }),
  str: (s: string): ValueJson => ({ scalar: { string: s } }),
  none: { none: {} } as ValueJson,
};

// A slot: its type, or its type with a fixture or a default.
export type Slot = DataTypeJson | { type: DataTypeJson; fixture?: ValueJson; default?: ValueJson };

export function ins(slots: Record<string, Slot>): NamedInputSpecJson[] {
  return Object.entries(slots).map(([name, slot]) => {
    const { type, fixture, default: defaultValue } = 'type' in slot ? slot : { type: slot, fixture: undefined, default: undefined };
    return {
      name,
      spec: {
        dataType: type,
        ...(fixture !== undefined && { fixture }),
        ...(defaultValue !== undefined && { defaultValue }),
      },
    };
  });
}

export function outs(slots: Record<string, DataTypeJson>): NamedOutputSpecJson[] {
  return Object.entries(slots).map(([name, dataType]) => ({ name, spec: { dataType } }));
}

export const fn = (functionId: string, inputs: Record<string, Slot>, outputs: Record<string, DataTypeJson>): NodeJson =>
  ({ function: { functionId, inputs: ins(inputs), outputs: outs(outputs) } });

export const widget = (inputs: Record<string, Slot>, outputs: Record<string, DataTypeJson>): NodeJson =>
  ({ widget: { inputs: ins(inputs), outputs: outs(outputs) } });

export const arc = (source: number, sourceKey: string, target: number, targetKey: string): ArcJson =>
  ({ source: { nodeId: source, slotKey: sourceKey }, target: { nodeId: target, slotKey: targetKey } });

export const vmJson = (values: Record<string, ValueJson>): ValueMapJson =>
  ({ items: Object.entries(values).map(([name, value]) => ({ name, value })) });

export const vm = (values: Record<string, ValueJson>): ValueMap => fromJson(ValueMapSchema, vmJson(values));

export const dag = (json: DAGJson): DAG => fromJson(DAGSchema, json);

export const request = (json: ComputeRequestJson): ComputeRequest => fromJson(ComputeRequestSchema, json);

export const brickMeta = (inputs: Record<string, Slot>, outputs: Record<string, DataTypeJson>): FunctionMetadata =>
  fromJson(FunctionMetadataSchema, { inputs: ins(inputs), outputs: Object.entries(outputs).map(([name, dataType]) => ({ name, dataType })) });

// The scalar values in a value map by name, an int as a string
export function scalars(values: ValueMap | undefined): Record<string, unknown> {
  return Object.fromEntries((values?.items ?? []).map((i) => {
    const value = i.value?.union;
    return [i.name, value?.case === 'scalar' ? value.value.union.value : value?.value];
  }));
}
