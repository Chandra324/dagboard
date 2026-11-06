import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { ActionIcon, rem, Tooltip } from '@mantine/core';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { ASSISTANT_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import {
  useDrawerShown,
  useRightDrawer,
} from '../layouts/main-layout/drawers/drawer-store.ts';

/**
 * The right drawer's toggle, always the top bar's last icon, pressed while the assistant
 * shows. `compact`: a toolbar's size, as its own icon buttons, in place of the header's. Its tooltip
 * says what a click does, and closes once it's clicked, as the toolbar's buttons' do, so it
 * doesn't stay over the drawer; its name stays "Open AI assistant", pressed while it shows.
 */
const OpenAIAssistantButton = ({ compact = false }: { compact?: boolean }) => {
  // ** global state ** //
  const aiAssistantIsOpen = useDrawerShown('right');
  const toggle = useRightDrawer((state) => state.toggle);

  // ** local state ** //
  // Closed once clicked, until the pointer or the focus leaves it
  const [quiet, setQuiet] = useState(false);

  return (
    <Tooltip
      label={aiAssistantIsOpen ? t('Close AI assistant') : t('Open AI assistant')}
      withArrow
      opened={quiet ? false : undefined}
    >
      <ActionIcon
        variant={aiAssistantIsOpen ? 'default' : 'subtle'}
        aria-label={t('Open AI assistant')}
        aria-pressed={aiAssistantIsOpen}
        data-tour="ai-assistant"
        radius="md"
        size={compact ? 'md' : rem(40)}
        onClick={() => {
          setQuiet(true);
          toggle();
        }}
        onMouseLeave={() => setQuiet(false)}
        onBlur={() => setQuiet(false)}
      >
        <CustomIconWrapper
          icon={ASSISTANT_ICON}
          size={compact ? 'sm' : 'lg'}
        />
      </ActionIcon>
    </Tooltip>
  );
};

export default OpenAIAssistantButton;
