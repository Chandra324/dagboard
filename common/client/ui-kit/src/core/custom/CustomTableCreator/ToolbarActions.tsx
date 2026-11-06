// The table's toolbar buttons: adding a column or a row, and the full screen toggle
import { t } from '@microquant/model/core/i18n/locale';
import { ActionIcon, Tooltip } from '@mantine/core';

import CustomIcon from '../CustomIcon.tsx';
import { CustomGroup } from '../CustomGroup.tsx';

interface ToolbarButton {
  label: string;
  icon: string;
  onClick: () => void;
  disabled?: boolean;
}

interface ToolbarActionsProps {
  /** Whether Add Column shows */
  canAddColumn: boolean;
  /** Whether Add Row is disabled, as a table with no columns has no row to add */
  noColumns: boolean;
  isFullScreen: boolean;
  onAddColumn: () => void;
  onAddRow: () => void;
  onToggleFullScreen: () => void;
}

export function ToolbarActions({
  canAddColumn,
  noColumns,
  isFullScreen,
  onAddColumn,
  onAddRow,
  onToggleFullScreen,
}: ToolbarActionsProps) {
  const buttons: ToolbarButton[] = [
    ...(canAddColumn
      ? [
          {
            label: t('Add Column'),
            icon: 'tabler:column-insert-left',
            onClick: onAddColumn,
          },
        ]
      : []),
    {
      label: t('Add Row'),
      icon: 'tabler:row-insert-top',
      onClick: onAddRow,
      disabled: noColumns,
    },
    {
      label: t('Toggle Fullscreen'),
      icon: isFullScreen ? 'tabler:minimize' : 'tabler:maximize',
      onClick: onToggleFullScreen,
    },
  ];

  return (
    <CustomGroup style={{ justifySelf: 'flex-end' }}>
      {buttons.map(({ label, icon, onClick, disabled }) => (
        <Tooltip key={label} label={label}>
          <ActionIcon onClick={onClick} aria-label={label} disabled={disabled}>
            <CustomIcon icon={icon} />
          </ActionIcon>
        </Tooltip>
      ))}
    </CustomGroup>
  );
}
