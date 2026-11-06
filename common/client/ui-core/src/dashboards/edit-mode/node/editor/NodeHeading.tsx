// The node editor's heading: the node's icon and name, which opens what switches it to another
// brick or widget, or, for a widget the app doesn't have, says why it can't switch.
import { t } from '@microquant/model/core/i18n/locale';
import { Accordion, Group, Stack, Text, Tooltip } from '@mantine/core';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import { InfoTip } from '../InfoTip.tsx';
import { SelectedNodeAlternator } from '../SelectedNodeAlternator.tsx';

export function NodeHeading({
  nodeType,
  title,
  icon,
  isUnknownWidget,
  initialNode,
  nodeId,
  bucket,
  reOpenEditor,
  onReplace,
  unchanged,
}: {
  nodeType: NodeType['type'];
  title: string;
  icon: string;
  isUnknownWidget: boolean;
  /** The node as the dagboard has it, which the alternatives replace. */
  initialNode: NodeType;
  nodeId: number;
  /** The dagboard's bucket, whose source's bricks the alternatives are. */
  bucket?: string;
  reOpenEditor: (selectedNode: NodeType, nodeId?: number) => void;
  /** Opens Replace brick… on a function node, which waits for the editor's changes. */
  onReplace?: () => void;
  /** Whether the editor has no changes. */
  unchanged: boolean;
}) {
  return (
    <Stack align="center">
      <Stack w="50%">
        {isUnknownWidget ? (
          <Stack gap={4} align="center">
            <Group justify="center">
              <CustomIcon icon={icon} />
              <Text data-tour="node-editor-selected-node-text">{title}</Text>
            </Group>
            <Text size="sm" c="dimmed" ta="center">
              {t("This brick isn't available here, so its settings and type can't be changed.")}
            </Text>
          </Stack>
        ) : (
          <Group gap="xs" wrap="nowrap" align="flex-start">
            <Accordion flex={1}>
              <Accordion.Item value="edit-node">
                <Accordion.Control>
                  <Group justify="center">
                    {icon && <CustomIcon icon={icon} />}

                    <Text data-tour="node-editor-selected-node-text">
                      {title}
                    </Text>
                  </Group>
                </Accordion.Control>
                <Accordion.Panel>
                  {nodeType == 'function' && onReplace ? (
                    <ReplaceBrickButton
                      onReplace={onReplace}
                      unchanged={unchanged}
                    />
                  ) : (
                    <SelectedNodeAlternator
                      node={initialNode}
                      nodeId={nodeId}
                      bucket={bucket}
                      reOpenEditor={reOpenEditor}
                    />
                  )}
                </Accordion.Panel>
              </Accordion.Item>
            </Accordion>
            <InfoTip
              label={t('More about switching it')}
              text={
                nodeType == 'function'
                  ? t('Click its name to put another brick in its place, keeping the links that still fit.')
                  : t('Click its type to switch to another. Those that match its inputs and outputs come first.')
              }
              testId="node-editor-type-info"
            />
          </Group>
        )}
      </Stack>
    </Stack>
  );
}

function ReplaceBrickButton({
  onReplace,
  unchanged,
}: {
  onReplace: () => void;
  unchanged: boolean;
}) {
  return (
    <Tooltip
      label={t("Apply or cancel this editor's changes first")}
      disabled={unchanged}
    >
      <Group justify="center">
        <CustomButton
          variant="default"
          leftSection={<CustomIcon icon="tabler:replace" />}
          disabled={!unchanged}
          onClick={() => onReplace()}
        >
          {t('Replace brick…')}
        </CustomButton>
      </Group>
    </Tooltip>
  );
}
