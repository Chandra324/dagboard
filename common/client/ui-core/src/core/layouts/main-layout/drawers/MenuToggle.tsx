import { t } from '@microquant/model/core/i18n/locale';
import { ActionIcon, rem } from '@mantine/core';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { MENU_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { drawerShown, useLeftDrawer, useWide } from './drawer-store.ts';

/**
 * The left drawer's toggle, at the start of the top bar while the drawer isn't docked: on a
 * phone, closed, or in the dagboard's full view. The right drawer's is the assistant's robot, at the
 * top bar's end. `compact`: a toolbar's size, as its own icon buttons, in place of the header's.
 */
export function MenuToggle({ compact = false }: { compact?: boolean }) {
  // ** global state ** //
  const wide = useWide();
  const shown = useLeftDrawer((drawer) => drawerShown(drawer, wide));
  const toggle = useLeftDrawer((drawer) => drawer.toggle);

  return (
    <ActionIcon
      variant="subtle"
      aria-label={shown ? t('Close the menu') : t('Open the menu')}
      aria-expanded={shown}
      data-tour="menu-toggle"
      radius="md"
      size={compact ? 'md' : rem(40)}
      onClick={toggle}
    >
      <CustomIconWrapper icon={MENU_ICON} size={compact ? 'sm' : undefined} />
    </ActionIcon>
  );
}
