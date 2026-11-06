// The brick API check: what's out of sync between a dagboard's function nodes and
// their bricks, which the editor shows when a dagboard opens, and the monoserver before a source's
// update is applied, and whether a brick's API changed from one release of its library to
// the next, which a library may not do to a released brick. Slots are compared as the model holds
// them, as Replace brick… maps them (slot-mapping.ts).
import type { DAGJson } from '@microquant/contracts/shared/dag';
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import { isEqual } from 'lodash-es';

import type { FunctionNode, NodeType } from '../types/DashboardWrapper.ts';
import type { NamedVariable } from '../types/LatestWidgetConfig.ts';
import { fromNamedDataType } from './converters/named-data-type-converter.ts';
import { fromNamedInputSpec } from './converters/named-input-spec-converter.ts';
import { fromNamedOutputSpec } from './converters/named-output-spec-converter.ts';
import type { Slots } from './slot-mapping.ts';

/**
 * How a slot changed, by name: `added` or `removed`; `retyped`, its type or container; `default`,
 * an input's default value; `moved`, its place among the slots that both sides have.
 */
type SlotChangeKind = 'added' | 'removed' | 'retyped' | 'default' | 'moved';

/** A slot that changed, as it was and as it is: an added slot has no `before`, a removed one no `after`. */
export interface SlotChange {
  name: string;
  kind: SlotChangeKind;
  before?: NamedVariable;
  after?: NamedVariable;
}

/** The slots that changed on each side: in the order of the slots after, then the removed ones. */
export interface ApiChanges {
  inputs: SlotChange[];
  outputs: SlotChange[];
}

// How a slot that both sides have changed, the first that applies, or not at all
function kindOf(
  before: NamedVariable,
  after: NamedVariable,
  moved: boolean,
): SlotChangeKind | undefined {
  if (before.type !== after.type || before.container !== after.container) return 'retyped';
  if (!isEqual(before.defaultValue, after.defaultValue)) return 'default';
  return moved ? 'moved' : undefined;
}

function compareSide(
  before: readonly NamedVariable[],
  after: readonly NamedVariable[],
): SlotChange[] {
  const was = new Map(before.map((slot) => [slot.name, slot]));
  const now = new Set(after.map((slot) => slot.name));
  // The slots both sides have, in the order they were in, to tell which moved
  const kept = before.filter((slot) => now.has(slot.name)).map((slot) => slot.name);
  const changes: SlotChange[] = [];
  let place = 0;
  after.forEach((slot) => {
    const old = was.get(slot.name);
    if (old === undefined) {
      changes.push({ name: slot.name, kind: 'added', after: slot });
      return;
    }
    const kind = kindOf(old, slot, kept[place++] !== slot.name);
    if (kind !== undefined) changes.push({ name: slot.name, kind, before: old, after: slot });
  });
  before.forEach((slot) => {
    if (!now.has(slot.name)) changes.push({ name: slot.name, kind: 'removed', before: slot });
  });
  return changes;
}

/**
 * What changed from `before`'s slots to `after`'s, by name, ignoring inputs' fixtures and outputs'
 * aliases, which are a dagboard's own. No change means the two are the same API.
 */
export function compareSlots(before: Slots, after: Slots): ApiChanges {
  return {
    inputs: compareSide(before.inputs, after.inputs),
    outputs: compareSide(before.outputs, after.outputs),
  };
}

/** Whether no slot changed. */
export function sameApi(changes: ApiChanges): boolean {
  return changes.inputs.length === 0 && changes.outputs.length === 0;
}

/**
 * A brick's slots as a function node takes them from its metadata, with no fixtures: what the
 * out-of-sync fix gives the node. The fixtures aren't read, so one the model can't convert, such as
 * a dataframe's in protobuf's JSON, which leaves out its index's unset values, doesn't fail.
 */
export function brickSlots(metadata: FunctionMetadataJson): Slots {
  return {
    inputs: (metadata.inputs ?? []).map((input) =>
      fromNamedInputSpec({ ...input, spec: { ...input.spec, fixture: undefined } }),
    ),
    outputs: (metadata.outputs ?? []).map(fromNamedDataType),
  };
}

/**
 * What's out of sync between a function node and its brick: the brick is `missing`, or its slots
 * `changed` from the node's, to the brick's slots now.
 */
type NodeSync =
  | { kind: 'missing'; functionId: string }
  | { kind: 'changed'; functionId: string; brick: Slots; changes: ApiChanges };

/**
 * The function nodes of `nodesById` that are out of sync with their bricks in `bricks`, the bricks'
 * metadata by function id, each with what's out of sync. A node in sync isn't listed.
 */
export function outOfSyncNodes(
  nodesById: Readonly<Record<number, NodeType>>,
  bricks: Readonly<Record<string, FunctionMetadataJson | undefined>>,
): Record<number, NodeSync> {
  const outOfSync: Record<number, NodeSync> = {};
  Object.entries(nodesById).forEach(([id, node]) => {
    if (node.type !== 'function') return;
    const { functionId } = node;
    const metadata = bricks[functionId];
    if (metadata === undefined) {
      outOfSync[Number(id)] = { kind: 'missing', functionId };
      return;
    }
    const brick = brickSlots(metadata);
    const changes = compareSlots(node, brick);
    if (!sameApi(changes)) outOfSync[Number(id)] = { kind: 'changed', functionId, brick, changes };
  });
  return outOfSync;
}

/**
 * The function nodes of a DAG, by node id, with their slots as the model holds them, for
 * outOfSyncNodes where there's no dagboard model, as in the monoserver. They have no
 * settings, which the check doesn't read.
 */
export function dagFunctionNodes(
  dag: DAGJson | undefined,
): Record<number, FunctionNode> {
  const nodes: Record<number, FunctionNode> = {};
  Object.entries(dag?.nodes ?? {}).forEach(([id, node]) => {
    const fn = node.function;
    if (fn === undefined) return;
    nodes[Number(id)] = {
      type: 'function',
      functionId: fn.functionId ?? '',
      inputs: (fn.inputs ?? []).map(fromNamedInputSpec),
      outputs: (fn.outputs ?? []).map(fromNamedOutputSpec),
      settings: [],
    };
  });
  return nodes;
}

/**
 * Whether a change of a brick's slots breaks the dagboards built on the brick before it: an input
 * or output removed or retyped, or a required input added, one with no default (None is one). The
 * others keep those dagboards' wiring and results, since a node keeps its own copy of its slots,
 * defaults included: an optional input or an output added, a default changed, a slot moved.
 */
export function breaksApi(side: keyof ApiChanges, change: SlotChange): boolean {
  switch (change.kind) {
    case 'removed':
    case 'retyped':
      return true;
    case 'added':
      return side === 'inputs' && change.after?.defaultValue === undefined;
    default:
      return false;
  }
}

/** A brick's API from one release of its library to the next. */
interface ReleaseApiCheck {
  /**
   * Whether its API changed: the brick went away, or one of its slots' changes breaks (`breaksApi`).
   * A minor or patch tag may not change a released brick's API.
   */
  apiChanged: boolean;
  /** Whether the brick went away. */
  removed: boolean;
  /** The changes of its slots that break. */
  breaking: ApiChanges;
  /** Its slots' other changes, which a dagboard's nodes show as out of sync until they're fixed. */
  compatible: ApiChanges;
}

/**
 * Whether a brick's API changed from its metadata at one release of its library, `before`, to the
 * next, `after`, which is none when the brick went away.
 */
export function releaseApiCheck(
  before: FunctionMetadataJson,
  after: FunctionMetadataJson | undefined,
): ReleaseApiCheck {
  const changes = compareSlots(
    brickSlots(before),
    after === undefined ? { inputs: [], outputs: [] } : brickSlots(after),
  );
  const split = (breaking: boolean): ApiChanges => ({
    inputs: changes.inputs.filter((change) => breaksApi('inputs', change) === breaking),
    outputs: changes.outputs.filter((change) => breaksApi('outputs', change) === breaking),
  });
  const breaking = split(true);
  return {
    apiChanged: after === undefined || !sameApi(breaking),
    removed: after === undefined,
    breaking,
    compatible: split(false),
  };
}
