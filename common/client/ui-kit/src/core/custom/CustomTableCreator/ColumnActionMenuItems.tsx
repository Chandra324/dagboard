// A column's action menu: its data type, whether it's an index, and clearing or deleting it, under
// the table's own items for the column, if it has any
import { t } from '@microquant/model/core/i18n/locale';
import type { ReactNode } from 'react';
import { Menu, Switch } from '@mantine/core';
import type { ScalarType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import CustomIcon from '../CustomIcon.tsx';
import type { ColumnLimits } from './column-options.ts';
import { TABLE_DATA_TYPE_CONFIG } from './table-columns.ts';
import { MENU_ITEM_LABEL_SX } from './table-styles.ts';
import type { ColumnState, TableCreatorColumnOptions } from './table-types.ts';

/** Whether the table's own menu items, a fragment of them, hold any item */
function hasMenuItems(items: ReactNode) {
  return items && typeof items === 'object' && 'props' in items
    ? (items.props as { children: unknown[] }).children.filter(Boolean).length >
        0
    : false;
}

interface ColumnActionMenuItemsProps {
  column: ColumnState | undefined;
  options: TableCreatorColumnOptions | undefined;
  limits: ColumnLimits;
  /** The table's own menu items for the column */
  internalItems: ReactNode;
  onSetDataType: (dataType: ScalarType) => void;
  onSetIsIndex: (isIndex: boolean) => void;
  onClear: () => void;
  onDelete: () => void;
}

export function ColumnActionMenuItems({
  column,
  options,
  limits,
  internalItems,
  onSetDataType,
  onSetIsIndex,
  onClear,
  onDelete,
}: ColumnActionMenuItemsProps) {
  const {
    enableRemoveColumn,
    enableChangeIndexColumnDataType,
    enableChangeValueColumnDataType,
    enableChangeColumnIsIndex,
  } = options || {};
  const {
    canAddIndexColumn,
    canRemoveIndexColumn,
    canAddValueColumn,
    canRemoveValueColumn,
  } = limits;

  const isIndexCol = column?.isIndex;
  const canSwitchIndexColToValueCol =
    canRemoveIndexColumn && isIndexCol && canAddValueColumn;
  const canSwitchValueColToIndexCol =
    canRemoveValueColumn && !isIndexCol && canAddIndexColumn;
  const disableIndexSwitch = isIndexCol
    ? !canSwitchIndexColToValueCol
    : !canSwitchValueColToIndexCol;

  const canRemoveColumn =
    enableRemoveColumn &&
    ((isIndexCol && canRemoveIndexColumn) ||
      (!isIndexCol && canRemoveValueColumn));

  const canChangeDataType =
    (isIndexCol && enableChangeIndexColumnDataType) ||
    (!isIndexCol && enableChangeValueColumnDataType);

  return (
    <>
      {hasMenuItems(internalItems) ? (
        <>
          {internalItems}
          <Menu.Divider />
        </>
      ) : null}
      {canChangeDataType && (
        <>
          <Menu.Label>{t('Column Data Type')}</Menu.Label>
          {Object.entries(TABLE_DATA_TYPE_CONFIG).map(
            ([type, { name, icon }]) => {
              const isChosenDataType = column?.dataType === type;
              return (
                <Menu.Item
                  key={name}
                  leftSection={<CustomIcon icon={icon} size="sm" />}
                  onClick={() => onSetDataType(type as ScalarType)}
                  disabled={isChosenDataType}
                >
                  {name}
                </Menu.Item>
              );
            }
          )}
          <Menu.Divider />
        </>
      )}
      <Menu.Label>{t('Actions')}</Menu.Label>
      {enableChangeColumnIsIndex && (
        <Menu.Item disabled={disableIndexSwitch}>
          <Switch
            checked={column?.isIndex}
            onChange={(e) => {
              onSetIsIndex(e.target.checked);
            }}
            disabled={disableIndexSwitch}
            label={t('Is Index')}
          />
        </Menu.Item>
      )}
      <Menu.Item
        color="orange"
        leftSection={<CustomIcon icon="tabler:x" size="sm" />}
        sx={MENU_ITEM_LABEL_SX}
        onClick={onClear}
      >
        {t('Clear Column Data')}
      </Menu.Item>
      {canRemoveColumn && (
        <Menu.Item
          color="red"
          leftSection={<CustomIcon icon="tabler:trash" size="sm" />}
          sx={MENU_ITEM_LABEL_SX}
          onClick={onDelete}
        >
          {t('Delete Column')}
        </Menu.Item>
      )}
    </>
  );
}
