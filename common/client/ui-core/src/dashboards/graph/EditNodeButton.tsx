import { t } from '@microquant/model/core/i18n/locale';
import { ActionIcon } from '@mantine/core';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import { useEditorModal } from '../edit-mode/node/useEditorModal.tsx';

/** A node's edit button, at the end of its box's head in the graph editor */
export const EditNodeButton = ({
  nodeId,
  node,
}: {
  nodeId: number;
  node: NodeType;
}) => {
  const openNodeEditor = useEditorModal();

  return (
    <ActionIcon
      variant="subtle"
      color="gray"
      size="sm"
      onClick={() => openNodeEditor(node, nodeId)}
      aria-label={t('Edit node')}
      style={{ flexShrink: 0 }}
    >
      <CustomIcon icon="tabler:dots-vertical" size="sm" />
    </ActionIcon>
  );
};
