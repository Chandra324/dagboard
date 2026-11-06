// A node's input values, from dagger's getNodeInputs (dagengine/nodeutils.go). Each slot
// takes the node's fixture, else the value on its incoming arc, else its default.

import type { InputSpec, Vertex } from '@microquant/contracts/shared/dag';
import { NodeErr, type NodeErrorCode } from './errors.ts';
import type { Slots } from './slots.ts';
import { compatibleValueDataType } from './typecheck.ts';

// target node -> target slot -> source vertex
export type IncomingArcs = Map<number, Map<string, Vertex | undefined>>;

type InputsResult = { inputs: Slots | undefined } | { error: NodeErr };

export function nodeInputs(
  nid: number,
  specs: Map<string, InputSpec | undefined>,
  incoming: IncomingArcs,
  results: Map<number, Slots | undefined>,
  optimistic: boolean,
): InputsResult {
  if (specs.size === 0) {
    return { inputs: undefined };
  }
  const inputs: Slots = new Map();
  const arcs = incoming.get(nid);
  for (const [slot, spec] of specs) {
    const dataType = spec?.dataType;

    // Fixture
    const fixture = spec?.fixture;
    if (fixture !== undefined) {
      if (!compatibleValueDataType(fixture, dataType, optimistic)) {
        return { error: new NodeErr('INCOMPATIBLE_FIXTURE').withDetails('input fixture', slot) };
      }
      inputs.set(slot, fixture);
      continue;
    }

    // Incoming arc. An arc without a source reads as node 0, slot "".
    if (arcs?.has(slot)) {
      const source = arcs.get(slot);
      const sourceId = source?.nodeId ?? 0;
      const sourceKey = source?.slotKey ?? '';
      const arcError = (code: NodeErrorCode) =>
        ({ error: new NodeErr(code).withDetails('source', sourceId).withDetails('source_key', sourceKey).withDetails('input_key', slot) });
      const value = results.get(sourceId)?.get(sourceKey);
      if (value === undefined) {
        return arcError('MISSING_PARENT_OUTPUT');
      }
      if (!compatibleValueDataType(value, dataType, optimistic)) {
        return arcError('INCOMPATIBLE_INPUT');
      }
      if (value.union.case === 'none') {
        // A None falls back on the default, which is not type-checked here.
        if (spec?.defaultValue === undefined) {
          return arcError('MISSING_INPUT');
        }
        inputs.set(slot, spec.defaultValue);
        continue;
      }
      inputs.set(slot, value);
      continue;
    }

    // Default
    const defaultValue = spec?.defaultValue;
    if (defaultValue === undefined) {
      return { error: new NodeErr('MISSING_INPUT', 'Missing field:', slot).withDetails('input_key', slot) };
    }
    if (!compatibleValueDataType(defaultValue, dataType, optimistic)) {
      return { error: new NodeErr('INCOMPATIBLE_DEFAULT').withDetails('input_key', slot) };
    }
    inputs.set(slot, defaultValue);
  }
  return { inputs };
}
