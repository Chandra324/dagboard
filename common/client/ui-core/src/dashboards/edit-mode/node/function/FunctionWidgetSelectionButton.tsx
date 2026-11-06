import { Menu } from '@mantine/core';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { DAGBOARD_FUNCTION_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import {
  BRICK_KINDS,
  type BrickKind,
} from '../../../../functions/utils/fn-utils.ts';
import { useNewFunctionWidget } from './useNewFunctionWidget.tsx';

/**
 * The ƒx tab's Add: a menu of Logic Brick and Link Brick, each of which opens its picker,
 * as the + menu's do
 */
export const FunctionWidgetSelectionButton = ({
  label = 'Logic Brick',
  leftIcon = DAGBOARD_FUNCTION_ICON,
}: {
  label?: string;
  leftIcon?: string | null;
}) => {
  const openPicker: Record<BrickKind, () => void> = {
    logic: useNewFunctionWidget('logic'),
    link: useNewFunctionWidget('link'),
  };

  return (
    <Menu position="bottom-end" shadow="md">
      <Menu.Target>
        <CustomButton
          data-tour="new-function-widget-button"
          leftIcon={leftIcon && <CustomIcon icon={leftIcon} />}
          onlyIconWhenExtraSmall
        >
          {label}
        </CustomButton>
      </Menu.Target>
      <Menu.Dropdown data-tour="new-function-widget-menu">
        {(['logic', 'link'] as BrickKind[]).map((kind) => (
          <Menu.Item
            key={kind}
            leftSection={<CustomIcon icon={BRICK_KINDS[kind].icon} />}
            onClick={() => openPicker[kind]()}
            data-tour={`new-function-widget-${kind}`}
          >
            {BRICK_KINDS[kind].name}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
};
