// Replace brick…'s second step: the user says where each of the node's inputs and outputs
// goes on the new brick, seeing which wires, aliases and test values each keeps or loses, and
// replaces it, in this node or in every node of the dagboard that uses the same brick.
import { t } from '@microquant/model/core/i18n/locale';
import type { ReactNode } from 'react';
import { Alert, Button, Checkbox, Group, Stack, Text } from '@mantine/core';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import type {
  SlotMapping,
  Wiring,
} from '@microquant/model/dashboards/utils/slot-mapping';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';

import { CodeChanges } from './CodeChanges.tsx';
import { nodeTitle } from '../node-title.ts';
import { SlotTable } from './SlotTable.tsx';
import { useSlotMapping } from './useSlotMapping.ts';

/** Replaces the nodes `nodeIds`, all of one brick, with `node`, each slot going where `mapping` says. */
export type OnReplace = (
  nodeIds: number[],
  node: FunctionNode,
  mapping: SlotMapping
) => void;

interface SlotMapperProps {
  nodeId: number;
  wiring: Wiring;
  next: FunctionNode;
  /** For the out-of-sync fix: `next` is the node's own brick, with its new slots. */
  synced: boolean;
  /** The nodes it replaces, all of one brick, when the user doesn't choose them. Default: `nodeId`, and the others that use its brick if the user says. */
  nodeIds?: number[];
  /** What the step says first, such as why the nodes map. */
  note?: ReactNode;
  onBack?: () => void;
  onReplace: OnReplace;
  onCancel: () => void;
}

export function SlotMapper({
  nodeId,
  wiring,
  next,
  synced,
  nodeIds: fixed,
  note,
  onBack,
  onReplace,
  onCancel,
}: SlotMapperProps) {
  const {
    node,
    mapping,
    change,
    others,
    everywhere,
    setEverywhere,
    nodeIds,
    dropped,
    aliasesDropped,
    unfed,
  } = useSlotMapping(wiring, nodeId, next, fixed);

  return (
    <Stack data-tour="replace-brick-mapping">
      <Text>
        {synced
          ? tNodes("{brick}'s inputs or outputs changed. Say where each of the node's goes.", { brick: <b>{nodeTitle(node)}</b> })
          : tNodes('Replacing {brick} with {next}. Say where each of its inputs and outputs goes.', {
              brick: <b>{nodeTitle(node)}</b>,
              next: <b>{nodeTitle(next)}</b>,
            })}
      </Text>
      {note}
      {(['inputs', 'outputs'] as const).map(
        (side) =>
          node[side].length > 0 && (
            <SlotTable
              key={side}
              side={side}
              nodeId={nodeId}
              wiring={wiring}
              slots={node[side]}
              nextSlots={next[side]}
              mapping={mapping[side]}
              dropped={dropped}
              aliasesDropped={aliasesDropped}
              onChange={(from, to) => change(side, from, to)}
            />
          )
      )}
      {unfed.length > 0 && (
        <Alert color="yellow" data-testid="replace-unfed">
          {t(
            '{count, plural, one {This input has nothing to feed it yet, so the node needs a wire or a value for it: {inputs}.} other {These inputs have nothing to feed them yet, so the node needs a wire or a value for them: {inputs}.}}',
            { count: unfed.length, inputs: unfed.map(({ name }) => name).join(', ') },
          )}
        </Alert>
      )}
      {others.length > 0 && (
        <Checkbox
          label={t('{count, plural, one {Also replace in the other node that uses {brick}} other {Also replace in the other # nodes that use {brick}}}', {
            count: others.length,
            brick: nodeTitle(node),
          })}
          checked={everywhere}
          onChange={(event) => setEverywhere(event.currentTarget.checked)}
        />
      )}
      {!synced && <CodeChanges from={node.functionId} to={next.functionId} />}
      <Group justify="space-between">
        {onBack ? (
          <Button variant="default" onClick={onBack}>
            {t('Back')}
          </Button>
        ) : (
          <span />
        )}
        <Group>
          <Button variant="default" onClick={onCancel}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => onReplace(nodeIds, next, mapping)}>
            {synced ? t('Apply') : t('Replace')}
          </Button>
        </Group>
      </Group>
    </Stack>
  );
}
