import { t } from '@microquant/model/core/i18n/locale';
import { Badge, Tooltip } from '@mantine/core';

import { useDagboardContext } from '../../providers/DagboardProvider/DagboardProvider.tsx';

/** Marks a widget whose node was cancelled, so it shows its values from before the run */
export function NotUpdatedMark({
  nodeId,
  corner = 'left',
}: {
  nodeId: number;
  /** The widget's top corner that holds the mark */
  corner?: 'left' | 'right';
}) {
  const isCancelled = useDagboardContext(
    (s) => s.nodeRunStates[nodeId] === 'cancelled'
  );

  if (!isCancelled) {
    return null;
  }

  return (
    <Tooltip
      label={t('The run was cancelled before this brick updated, so it shows its last values')}
      withinPortal
      multiline
      maw={300}
    >
      <Badge
        size="xs"
        variant="light"
        color="yellow"
        style={{ position: 'absolute', top: 4, [corner]: 4, zIndex: 201 }}
        data-tour={`not-updated-${nodeId}`}
      >
        {t('Not updated')}
      </Badge>
    </Tooltip>
  );
}
