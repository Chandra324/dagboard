import { t } from '@microquant/model/core/i18n/locale';
import { Select, Table, Text } from '@mantine/core';
import type { Edge } from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  slotsMatch,
  type SlotMapping,
  type Wiring,
} from '@microquant/model/dashboards/utils/slot-mapping';

import { slotType } from '../../../../../functions/utils/brick-signature.ts';
import { slotParts, takenSlots, type MappedSlot } from './slot-parts.ts';

// The choice of no slot on the new brick
const NONE = '__none__';

// A slot's name, or `output` for a brick's single unnamed output
const slotLabel = (name: string) => name || 'output';

interface SlotTableProps {
  side: keyof SlotMapping;
  nodeId: number;
  wiring: Wiring;
  /** The node's slots on `side`. */
  slots: NamedVariable[];
  /** The new brick's slots on `side`. */
  nextSlots: NamedVariable[];
  /** Where each of `slots` goes, by name: a slot of `nextSlots`, or null for none. */
  mapping: Record<string, string | null>;
  dropped: (edge: Edge) => boolean;
  aliasesDropped: string[];
  onChange: (from: string, to: string | null) => void;
}

/** The node's inputs or outputs: where each goes on the new brick, and what it keeps or loses. */
export function SlotTable({
  side,
  slots,
  mapping,
  onChange,
  ...rest
}: SlotTableProps) {
  return (
    <Table data-testid={`replace-${side}`}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>{side === 'inputs' ? t('Input') : t('Output')}</Table.Th>
          <Table.Th>{t('Goes to')}</Table.Th>
          <Table.Th>{t('What it keeps or loses')}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {slots.map((slot) => (
          <SlotRow
            key={slot.name}
            {...rest}
            side={side}
            slot={slot}
            to={mapping[slot.name] ?? null}
            taken={takenSlots(mapping, slot.name)}
            onChange={(to) => onChange(slot.name, to === NONE ? null : to)}
          />
        ))}
      </Table.Tbody>
    </Table>
  );
}

function SlotRow({
  taken,
  onChange,
  ...mapped
}: MappedSlot & {
  /** The new brick's slots another of the node's slots goes to. */
  taken: Set<string>;
  onChange: (to: string | null) => void;
}) {
  const { side, slot, to, nextSlots } = mapped;
  const parts = slotParts(mapped);
  const kept = parts.filter((part) => part.kept).map((part) => part.text);
  const lost = parts.filter((part) => !part.kept).map((part) => part.text);
  return (
    <Table.Tr data-testid={`replace-row-${side}-${slot.name}`}>
      <Table.Td>
        <Text size="sm">{slotLabel(slot.name)}</Text>
        <Text size="xs" c="dimmed">
          {slotType(slot)}
        </Text>
      </Table.Td>
      <Table.Td>
        <Select
          aria-label={t('Where {slot} goes', { slot: slotLabel(slot.name) })}
          allowDeselect={false}
          value={to ?? NONE}
          data={[
            ...nextSlots
              .filter((other) => slotsMatch(slot, other))
              .map((other) => ({
                value: other.name,
                label: `${slotLabel(other.name)} (${slotType(other)})`,
                disabled: taken.has(other.name),
              })),
            { value: NONE, label: t('none') },
          ]}
          onChange={onChange}
        />
      </Table.Td>
      <Table.Td>
        {kept.length > 0 && (
          <Text size="sm">{t('Keeps its {parts}', { parts: kept.join(', ') })}</Text>
        )}
        {lost.length > 0 && (
          <Text size="sm" c="red">
            {t('Loses its {parts}', { parts: lost.join(', ') })}
          </Text>
        )}
        {parts.length === 0 && (
          <Text size="sm" c="dimmed">
            {t('Nothing wired')}
          </Text>
        )}
      </Table.Td>
    </Table.Tr>
  );
}
