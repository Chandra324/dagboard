import { Button, Group, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import {
  useHasAssistant,
  useOpenAssistant,
} from '../../../core/ai-assistant/hooks/useAskAssistant.ts';
import useAppRouter from '../../../core/hooks/useAppRouter.tsx';
import { useShellSlotsIfAny } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../../../core/tenant/TenantProvider.tsx';
import {
  PRICES_BRICK,
  REAL_PRICES_BRICK,
} from '../../../core/tips/first-app.ts';
import { useFirstAppStore } from '../../../core/tips/useFirstAppStore.ts';
import { newFunctionPage } from '../../../functions/utils/fn-utils.ts';
import { GuidePopover } from './GuidePopover.tsx';

/** The end, once the app is saved: what to make next */
export function FirstAppEnd() {
  // ** global state ** //
  const { tips: editionTips } = useShellSlotsIfAny();
  const hasAssistant = useHasAssistant();
  const openAssistant = useOpenAssistant();
  const scope = useScope();
  const { push } = useAppRouter();
  const end = useFirstAppStore((s) => s.end);

  // ** handlers ** //
  // The edition's Make, or else a new brick's page
  const make = () => {
    end();
    if (editionTips?.make) {
      editionTips.make();
    } else {
      push(scope.links.function(newFunctionPage(scope)));
    }
  };

  return (
    <GuidePopover
      kind="end"
      title={t('Done: that’s a dagboard')}
      text={
        hasAssistant
          ? t('Next, make bricks of your own with Make, or ask the assistant to build an app for you.')
          : t('Next, make bricks of your own with Make.')
      }
      extra={
        <Text size="xs" c="dimmed" mt="xs">
          {t('Its prices are made up by {mock}, a mock feed. For real ones, swap in {real} later, with a Coinbase product such as BTC-USD.', { mock: PRICES_BRICK, real: REAL_PRICES_BRICK })}
        </Text>
      }
      actions={
        <>
          <Button size="xs" variant="subtle" onClick={end}>
            {t('Close')}
          </Button>
          <Group gap="xs" wrap="nowrap" ml="auto">
            {hasAssistant && (
              <Button
                size="xs"
                variant="default"
                onClick={() => {
                  end();
                  openAssistant();
                }}
              >
                {t('Ask the assistant')}
              </Button>
            )}
            <Button size="xs" onClick={make}>
              {t('Make')}
            </Button>
          </Group>
        </>
      }
    />
  );
}
