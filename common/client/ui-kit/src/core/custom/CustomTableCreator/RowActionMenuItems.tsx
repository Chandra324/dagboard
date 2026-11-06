// A row's action menu: clearing its data, or deleting it
import { t } from '@microquant/model/core/i18n/locale';
import { Menu } from '@mantine/core';

import CustomIcon from '../CustomIcon.tsx';
import { MENU_ITEM_LABEL_SX } from './table-styles.ts';

interface RowActionMenuItemsProps {
  onClear: () => void;
  onDelete: () => void;
}

export function RowActionMenuItems({
  onClear,
  onDelete,
}: RowActionMenuItemsProps) {
  return (
    <>
      <Menu.Label>{t('Actions')}</Menu.Label>
      <Menu.Item
        color="orange"
        leftSection={<CustomIcon icon="tabler:x" size="sm" />}
        sx={MENU_ITEM_LABEL_SX}
        onClick={onClear}
      >
        {t('Clear Row Data')}
      </Menu.Item>
      <Menu.Item
        color="red"
        leftSection={<CustomIcon icon="tabler:trash" size="sm" />}
        sx={MENU_ITEM_LABEL_SX}
        onClick={onDelete}
      >
        {t('Delete Row')}
      </Menu.Item>
    </>
  );
}
