import { t } from '@microquant/model/core/i18n/locale';
import { Button, Group, Stack, Text } from '@mantine/core';
import { useNavigate } from '@tanstack/react-router';

import {
  useShellSlots,
  type AssistantCreditsOffer,
} from '../../layouts/main-layout/ShellSlots.tsx';
import { creditsRanOutText } from './credits.ts';

const NO_OFFERS = (): AssistantCreditsOffer[] => [];

/**
 * What the panel shows in place of its input once the org's managed AI credits have run out: the edition's ways on for the users who may take them, such as buying credits and the
 * org's own AI engine, with the edition's note under them, or else that an admin of the org can.
 */
export const CreditsRanOut = () => {
  const {
    useAssistantCreditsOffers = NO_OFFERS,
    assistantCreditsOwner,
    AssistantCreditsNote,
  } = useShellSlots();
  const offers = useAssistantCreditsOffers();
  const nav = useNavigate();

  return (
    <Stack gap={8} data-testid="assistant-credits-ran-out">
      <Text size="sm" fw={500}>
        {creditsRanOutText(assistantCreditsOwner)}
      </Text>
      {offers.length > 0 ? (
        <>
          <Group gap={8}>
            {offers.map((offer, index) => (
              <Button
                key={offer.label}
                size="xs"
                variant={index === 0 ? 'filled' : 'default'}
                onClick={() =>
                  'to' in offer ? void nav({ to: offer.to }) : offer.onClick()
                }
              >
                {offer.label}
              </Button>
            ))}
          </Group>
          {AssistantCreditsNote && <AssistantCreditsNote />}
        </>
      ) : (
        <Text size="sm" c="dimmed">
          {t(
            'Ask an admin of your org to buy more credits or set up the org’s own AI engine.'
          )}
        </Text>
      )}
    </Stack>
  );
};
