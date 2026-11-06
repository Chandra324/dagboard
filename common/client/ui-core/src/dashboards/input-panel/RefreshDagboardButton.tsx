import { t } from '@microquant/model/core/i18n/locale';
import { ActionIcon, Tooltip } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

export const RefreshDagboardButton = () => {
  const forceDagRecompute = useDagboardContext((s) => s.forceDagRecompute);
  // A dagboard from outside refreshes nothing until the user trusts it
  const locked = useDagboardContext((s) => s.locked);
  return (
    <Tooltip label={t('Refresh')} withinPortal position="bottom">
      <ActionIcon
        disabled={locked}
        onClick={() => forceDagRecompute()}
        aria-label={t('Refresh dagboard')}
        data-tour="dagboard-refresh"
      >
        <CustomIcon icon="tabler:refresh" />
      </ActionIcon>
    </Tooltip>
  );
};
