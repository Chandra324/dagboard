// What a node's input or output keeps or loses as the mapping step maps it: its wires, its
// aliases and, for an input, its test value, which it keeps only on a slot of the same type.
import { t } from '@microquant/model/core/i18n/locale';
import type { Edge } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  slotsMatch,
  type SlotMapping,
  type Wiring,
} from '@microquant/model/dashboards/utils/slot-mapping';

import { nodeTitle } from '../node-title.ts';

/** One thing a slot has, as the mapping step names it, and whether the replace keeps it. */
export interface SlotPart {
  text: string;
  kept: boolean;
}

/** The slot `slot` of the node `nodeId`, on `side`, and where it goes on the new brick. */
export interface MappedSlot {
  side: keyof SlotMapping;
  nodeId: number;
  wiring: Wiring;
  slot: NamedVariable;
  /** The new brick's slot it goes to, or null for none. */
  to: string | null;
  /** The new brick's slots on `side`. */
  nextSlots: NamedVariable[];
  /** Whether the replace drops the wire `edge`. */
  dropped: (edge: Edge) => boolean;
  /** The aliases the replace drops. */
  aliasesDropped: string[];
}

/** The slot's wires, aliases and test value, each with whether the replace keeps it. */
export function slotParts({
  side,
  nodeId,
  wiring,
  slot,
  to,
  nextSlots,
  dropped,
  aliasesDropped,
}: MappedSlot): SlotPart[] {
  const wires = wiring.edges.filter((edge) =>
    side === 'inputs'
      ? edge.targetNodeId === nodeId && edge.targetVariableName === slot.name
      : edge.sourceNodeId === nodeId && edge.sourceVariableName === slot.name
  );
  const aliases = Object.entries(wiring.nodeAliases)
    .filter(
      ([, { nodeId: id, slotKey }]) => id === nodeId && slotKey === slot.name
    )
    .map(([alias]) => alias);
  const fixture =
    side === 'inputs' && slot.fixtureValue !== undefined
      ? to !== null &&
        slotsMatch(
          slot,
          nextSlots.find(({ name }) => name === to)
        )
      : undefined;
  return [
    ...wires.map((edge) => ({
      text:
        side === 'inputs'
          ? t('wire from {node}', { node: nodeTitle(wiring.nodesById[edge.sourceNodeId]) })
          : t('wire to {node}', { node: nodeTitle(wiring.nodesById[edge.targetNodeId]) }),
      kept: !dropped(edge),
    })),
    ...aliases.map((alias) => ({
      text: t('alias {alias}', { alias }),
      kept: !aliasesDropped.includes(alias),
    })),
    ...(fixture === undefined ? [] : [{ text: t('test value'), kept: fixture }]),
  ];
}

/** The new brick's slots that other slots of `mapping` than `name` go to already. */
export function takenSlots(
  mapping: Record<string, string | null>,
  name: string
): Set<string> {
  return new Set(
    Object.entries(mapping)
      .filter(
        (entry): entry is [string, string] =>
          entry[0] !== name && entry[1] !== null
      )
      .map(([, other]) => other)
  );
}
