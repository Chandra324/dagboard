import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { Alert, Group, Text } from '@mantine/core';
import type { NamedInputSpecJson } from '@microquant/contracts/shared/dag';
import type { NamedDataTypeJson } from '@microquant/contracts/shared/faasd';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';
import { slotsMatch } from '@microquant/model/dashboards/utils/slot-mapping';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import useDashboardStore from '../../hooks/useDashboardStore.ts';
import useFunctionInfo from '../../../functions/hooks/useFunctionInfo.ts';
import { functionNodeOf } from './function/Selection.tsx';

interface FunctionSyncAlertProps {
  functionName: string;
  nodeId: number;
  /** The node as the dagboard has it, with the slots it was saved with. */
  node?: FunctionNode;
  /**
   * Opens the mapping of the node's slots onto the brick's new ones, which the fix uses
   * where they don't line up by name and type. Without it, the fix matches them by name.
   */
  onMap?: (next: FunctionNode) => void;
  onSync: (
    inputs: NamedInputSpecJson[],
    updatedOutputs: NamedDataTypeJson[]
  ) => void;
}

const CHANGED = {
  get title() {
    return t('Logic Brick is out of sync');
  },
  get text() {
    return t(
      'The Logic Brick code was modified and inputs and/or outputs have changed.'
    );
  },
};

export default function FunctionSyncAlert({
  functionName,
  nodeId,
  node,
  onMap,
  onSync,
}: FunctionSyncAlertProps) {
  const functionError = useDashboardStore(
    (state) => state.functionErrors[nodeId]
  );
  // The check says which nodes' bricks are gone: its message is translated, so it can't tell
  const missing = useDashboardStore(
    (state) => state.missingFunctions[nodeId] === true
  );
  const [fixApplied, setFixApplied] = useState(false);
  const { data: functionInfo, status } = useFunctionInfo(functionName);
  const functionMetadata = functionInfo?.metadata;

  // A gone brick's message says why, such as a library older than the dagboard
  const { title, text } = missing
    ? { title: t('Logic Brick not found'), text: functionError }
    : CHANGED;
  const next =
    functionMetadata && functionNodeOf(functionName, functionMetadata);
  const mapped =
    onMap !== undefined &&
    node !== undefined &&
    next !== undefined &&
    !linesUp(node, next);

  return functionError != undefined && !fixApplied ? (
    <Alert
      icon={<CustomIcon icon="tabler:alert-circle" />}
      title={title}
      color="red"
    >
      <Group justify="space-between">
        <Text>{text}</Text>

        {!missing && (
          <CustomButton
            variant="filled"
            color="red"
            size="xs"
            loading={status === 'pending'}
            // The fix takes the brick's slots, which can't be read, as for a brick deleted since
            disabled={status !== 'pending' && functionMetadata === undefined}
            onClick={() => {
              if (functionMetadata === undefined) return;
              if (mapped && onMap && next) {
                onMap(next);
                return;
              }
              onSync(
                (functionMetadata.inputs ?? []).map((namedSpec) => ({
                  name: namedSpec.name,
                  spec: {
                    dataType: namedSpec.spec!.dataType,
                    defaultValue: namedSpec.spec!.defaultValue,
                    fixture: undefined,
                  },
                })),
                functionMetadata.outputs || []
              );
              setFixApplied(true);
            }}
          >
            {mapped ? t('Map inputs and outputs…') : t('Apply Fix')}
          </CustomButton>
        )}
      </Group>
    </Alert>
  ) : null;
}

/** Whether each of the node's slots has one of the same name and a matching type on the brick. */
export function linesUp(node: FunctionNode, next: FunctionNode): boolean {
  return (['inputs', 'outputs'] as const).every((side) =>
    node[side].every((slot) =>
      slotsMatch(
        slot,
        next[side].find(({ name }) => name === slot.name)
      )
    )
  );
}
