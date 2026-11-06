import { Button } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import { useFirstAppStore } from '../../../core/tips/useFirstAppStore.ts';
import { GuidePopover } from './GuidePopover.tsx';

/** The offer, beside the + */
export function FirstAppOffer() {
  const start = useFirstAppStore((s) => s.start);
  const end = useFirstAppStore((s) => s.end);
  return (
    <GuidePopover
      kind="offer"
      anchor="dagboard-add-floating"
      title={t('Build your first app in 2 minutes?')}
      text={t('Seven short steps make an app that charts made-up prices for a ticker and their moving average. Each step moves on once you’ve done it.')}
      actions={
        <>
          <Button size="xs" variant="default" onClick={end}>
            {t('Not now')}
          </Button>
          <Button size="xs" onClick={start}>
            {t('Start')}
          </Button>
        </>
      }
    />
  );
}
