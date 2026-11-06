import { Badge, Group, Tooltip } from '@mantine/core';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import type { NodeHighlight } from '../graph/graph-model.ts';
import { useEditorModal } from './node/useEditorModal.tsx';

export const FunctionSelectorButton = ({
  nodeId,
  node,
  label,
  icon,
  highlight,
}: {
  nodeId: number;
  node: NodeType;
  label: string;
  /** Its kind's icon, a Logic Brick's or a Link Brick's */
  icon: string;
  highlight?: NodeHighlight;
}) => {
  const openEditNode = useEditorModal();

  const button = (
    <CustomButton
      size="xs"
      variant="subtle"
      color={highlight?.color || 'gray'}
      key={nodeId}
      data-tour="dagboard-brick"
      onClick={() => openEditNode(node, nodeId)}
      leftSection={
        <Group gap={6} wrap="nowrap">
          <CustomIcon icon={icon} size="xs" />
          <Badge size="xs" color={highlight?.color || undefined}>
            {nodeId}
          </Badge>
        </Group>
      }
    >
      <Group justify="space-between">{label}</Group>
    </CustomButton>
  );

  if (highlight) {
    return (
      <Tooltip label={highlight.msg} withArrow multiline w={300}>
        {button}
      </Tooltip>
    );
  }

  return button;
};
