import { t } from '@microquant/model/core/i18n/locale';
import { Group, Select, Stack, Text } from '@mantine/core';
import type { AssistantCredits } from '@microquant/api-core';

import { useShellSlots } from '../../layouts/main-layout/ShellSlots.tsx';
import {
  creditsDetail,
  creditsNote,
  creditsText,
  formatCredits,
  type PlanModel,
} from './credits.ts';

// The app's amber text, or the same amber where the edition's theme doesn't name it: Mantine's
// orange text is too light to read on white
const NOTE_COLOR = 'var(--app-amber-text, light-dark(#9a5b0c, #e8ae6a))';

interface AssistantCreditsBarProps {
  credits: AssistantCredits;
  models: PlanModel[];
  /** The model that answers next: the one picked, or the plan's first. */
  model: PlanModel | undefined;
  onPick: (model: string) => void;
}

/**
 * The line over the panel's input while its questions are charged to managed AI credits: the model that answers, which the user picks from the plan's, each with its rates and
 * what a typical question costs, and the credits left, with a note when they're low or have run out.
 */
export const AssistantCreditsBar = ({
  credits,
  models,
  model,
  onPick,
}: AssistantCreditsBarProps) => {
  const { assistantCreditsOwner } = useShellSlots();
  const note = creditsNote(credits, assistantCreditsOwner);
  const detail = creditsDetail(credits);
  return (
    <Stack gap={4} mb={8}>
      <Group justify="space-between" gap={8} wrap="nowrap">
        {models.length > 0 && (
          <Select
            aria-label={t('AI model')}
            size="xs"
            variant="unstyled"
            w={170}
            allowDeselect={false}
            checkIconPosition="right"
            comboboxProps={{ width: 290, position: 'top-start' }}
            data={models.map(({ id, title }) => ({ value: id, label: title }))}
            value={model?.id ?? null}
            onChange={(value) => value && onPick(value)}
            renderOption={({ option }) => {
              const rated = models.find(({ id }) => id === option.value);
              return (
                <Stack gap={0}>
                  <Text size="sm">{option.label}</Text>
                  {rated && (
                    <Text size="xs" c="dimmed">
                      {t(
                        '{input} in, {output} out per million tokens · about {perMessage} a message',
                        {
                          input: formatCredits(rated.rates.input),
                          output: formatCredits(rated.rates.output),
                          perMessage: creditsText(rated.perMessage),
                        }
                      )}
                    </Text>
                  )}
                </Stack>
              );
            }}
            data-testid="assistant-model"
          />
        )}
        <Text size="xs" c="dimmed" ml="auto" data-testid="assistant-credits">
          {credits.unlimited
            ? t('Unlimited AI credits')
            : t('{credits} left', {
                credits: creditsText(Math.max(credits.balance, 0)),
              })}
        </Text>
      </Group>
      {detail && (
        <Text
          size="xs"
          c="dimmed"
          ta="right"
          data-testid="assistant-credits-detail"
        >
          {detail}
        </Text>
      )}
      {note && (
        <Text size="xs" c={NOTE_COLOR} data-testid="assistant-credits-note">
          {note}
        </Text>
      )}
    </Stack>
  );
};
