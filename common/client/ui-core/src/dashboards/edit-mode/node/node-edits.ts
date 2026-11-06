import { t } from '@microquant/model/core/i18n/locale';
import type { NamedInputSpecJson } from '@microquant/contracts/shared/dag';
import type { NamedDataTypeJson } from '@microquant/contracts/shared/faasd';
import type {
  Edge,
  NodeSlot,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { canUseAlias } from '@microquant/model/dashboards/utils/can-use-alias';
import { fromNamedDataType } from '@microquant/model/dashboards/utils/converters/named-data-type-converter';
import { fromNamedInputSpec } from '@microquant/model/dashboards/utils/converters/named-input-spec-converter';

/** An output in the node editor, with the alias it names it by, and why that alias can't be used. */
export interface OutputAlias {
  output: NamedVariable;
  alias: string;
  error?: string;
}

/** An edge the node editor's changes add to the dagboard or remove from it. */
export interface EdgeAction {
  action: 'add' | 'remove';
  edge: Edge;
}

/** The node's aliases, by the key of the slot each names. */
export function nodeAliasBySlotKey(
  nodeAliases: Record<string, NodeSlot>,
  nodeId: number
): Record<string, string> {
  const bySlotKey: Record<string, string> = {};
  for (const [alias, slot] of Object.entries(nodeAliases)) {
    if (slot.nodeId == nodeId) bySlotKey[slot.slotKey] = alias;
  }
  return bySlotKey;
}

/**
 * The node's outputs with their aliases: the one the editor gave, else the one the dagboard has,
 * else none. An alias is in error where an earlier output of the node, or another node, has it.
 */
export function aliasedOutputs({
  outputs,
  overrides,
  nodeAliases,
  nodeId,
}: {
  outputs: NamedVariable[];
  /** The aliases the editor gave, by the key of the slot each names */
  overrides: Record<string, string>;
  nodeAliases: Record<string, NodeSlot>;
  nodeId: number;
}): OutputAlias[] {
  const existing = nodeAliasBySlotKey(nodeAliases, nodeId);
  const aliased: OutputAlias[] = [];
  for (const output of outputs) {
    const alias = overrides[output.name] ?? existing[output.name] ?? '';
    const isValid =
      alias == '' ||
      (!aliased.some((earlier) => earlier.alias == alias) &&
        canUseAlias(nodeAliases, alias, nodeId, output.name));
    aliased.push({
      output,
      alias,
      error: isValid ? undefined : t('Alias is already in use'),
    });
  }
  return aliased;
}

// An edge's identity: the slots it links
const edgeKey = (edge: Edge) =>
  `${edge.sourceNodeId}:${edge.sourceVariableName}:${edge.targetNodeId}:${edge.targetVariableName}`;

/**
 * The edges to remove and then to add to go from `oldEdges` to `newEdges`, each once, in the order
 * they come.
 */
export function findEdgeActions(
  oldEdges: Edge[],
  newEdges: Edge[]
): EdgeAction[] {
  const oldByKey = new Map(oldEdges.map((edge) => [edgeKey(edge), edge]));
  const newByKey = new Map(newEdges.map((edge) => [edgeKey(edge), edge]));
  const removed = [...oldByKey].filter(([key]) => !newByKey.has(key));
  const added = [...newByKey].filter(([key]) => !oldByKey.has(key));
  return [
    ...removed.map(([, edge]) => ({ action: 'remove' as const, edge })),
    ...added.map(([, edge]) => ({ action: 'add' as const, edge })),
  ];
}

// Whether an input's fixed value stays as the sync changes it from `before` to `after`
const keepsValue = (before: NamedVariable | undefined, after: NamedVariable) =>
  before !== undefined &&
  before.type === after.type &&
  before.container === after.container;

/**
 * The node with its brick's current inputs and outputs, as the brick's sync gives them. An input
 * of the same name keeps its fixed value while its type and container stay: a value of another
 * type can't be sent as the input's.
 */
export function withSyncedSlots<N extends NodeType>(
  node: N,
  inputSpecs: NamedInputSpecJson[],
  outputTypes: NamedDataTypeJson[]
): N {
  const oldInputs = new Map(node.inputs.map((input) => [input.name, input]));
  const inputs = inputSpecs.map(fromNamedInputSpec).map(
    (input) =>
      ({
        ...input,
        fixtureValue: keepsValue(oldInputs.get(input.name), input)
          ? oldInputs.get(input.name)?.fixtureValue
          : undefined,
      }) as NamedVariable
  );
  return { ...node, inputs, outputs: outputTypes.map(fromNamedDataType) };
}

/**
 * The editor's field errors once the node's inputs changed from `before` to `after`: an input that
 * went, or whose type or container changed, has no field showing its error any more, so its error
 * goes with it rather than keep Save disabled with nothing to say why.
 */
export function errorsOfSyncedInputs(
  errors: Record<string, string | null>,
  before: NamedVariable[],
  after: NamedVariable[]
): Record<string, string | null> {
  const kept = { ...errors };
  for (const input of before) {
    const now = after.find(({ name }) => name === input.name);
    if (now === undefined || !keepsValue(input, now)) delete kept[input.name];
  }
  return kept;
}
