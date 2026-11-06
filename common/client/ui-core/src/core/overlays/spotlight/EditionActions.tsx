import { Box, Divider } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import type { ButtonMenuItem } from '../../layouts/main-layout/ShellSlots.tsx';
import { SpotlightAction } from './SpotlightAction.tsx';

/** The edition's own actions, such as the single-user app's Make…, over the results. */
export const EditionActions = ({ actions }: { actions: ButtonMenuItem[] }) => (
  <Box w="100%" data-testid="spotlight-edition-actions">
    {actions.map((action) => (
      <SpotlightAction
        key={action.title}
        id={action.title}
        label={action.title}
        description={action.description}
        leftSection={<CustomIcon icon={action.icon} />}
        onTrigger={action.onClick}
      />
    ))}
    <Divider my="4px" />
  </Box>
);
