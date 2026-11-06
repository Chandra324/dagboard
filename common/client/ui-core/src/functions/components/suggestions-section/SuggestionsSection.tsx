import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { ActionIcon, Divider, Stack, Text, TextInput } from '@mantine/core';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { cv } from '@microquant/ui-kit/core/utils/constants.ts';

import { useAssistantNeedsSetup } from '../../../core/ai-assistant/hooks/useAskAssistant.ts';
import { useEditionName } from '../../../core/appearance/AppearanceProvider.tsx';
import { useShellSlotsIfAny } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { isSubmitEnter } from '../../../core/utils/keyboard.ts';
import MonacoEditor from '../editor/MonacoEditor.tsx';

export type SuggestionPanelState = {
  prompt?: string;
  response?: string;
} | null;

interface SuggestionsSectionProps {
  suggestionPanelState: SuggestionPanelState;
  /** Monaco's language for the suggested code: the brick's, which the assistant writes in. */
  language?: 'python' | 'r';
  isFetching: boolean;
  onApplyCode: (code: string) => void;
  onPromptSubmit: (prompt: string) => void;
}

const SuggestionsSection = ({
  suggestionPanelState,
  language,
  isFetching,
  onApplyCode,
  onPromptSubmit,
}: SuggestionsSectionProps) => {
  // ** global state ** //
  const editionName = useEditionName();
  const { assistantSetup } = useShellSlotsIfAny();
  // What the assistant needs first, such as an AI linked, in place of the prompt until it's ready
  const needsSetup = useAssistantNeedsSetup();

  // ** local state ** //
  const [inputText, setInputText] = useState('');

  // ** local vars ** //
  const { prompt, response } = suggestionPanelState || {};

  // ** local vars ** //
  // A prompt to send: not a blank one, and not while a suggestion runs, whose answer would race
  // this one's
  const canSubmit = inputText.trim() !== '' && !isFetching;

  // ** handlers ** //
  const handlePromptSubmit = () => {
    if (!canSubmit) return;
    onPromptSubmit(inputText.trim());
    setInputText('');
  };

  return (
    <Stack h="100%" justify="space-between" style={{ overflow: 'hidden' }}>
      <Stack h="100%" gap={0}>
        {prompt && (
          <Stack gap={0} pt="4px">
            <Text size="sm" px="xs" lineClamp={3}>
              <Text span size="xs" c="dimmed" px="xs">
                {t('Prompt:')}
              </Text>
              {prompt}
            </Text>

            <Divider mt="4px" />
          </Stack>
        )}

        {(response || isFetching) && (
          // Read-only, so it's shown without a syntax check
          <MonacoEditor
            code={response || ''}
            language={language}
            isLoading={isFetching}
            readOnly
          />
        )}
      </Stack>

      {needsSetup && assistantSetup ? (
        <Stack p="xs" h="fit-content">
          <assistantSetup.Setup />
        </Stack>
      ) : (
        <Stack gap={0} h="fit-content">
          <CustomButton
            leftSection={<CustomIconWrapper icon="tabler:arrow-left" />}
            onClick={() => onApplyCode(response!)}
            disabled={isFetching || !response}
            size="xs"
            w="fit-content"
            ml="4px"
            mb="4px"
            variant="default"
          >
            {t('Apply Code')}
          </CustomButton>

          <TextInput
            data-tour="function-ai-code-prompt"
            m="-1px"
            size="lg"
            placeholder={
              editionName
                ? t('Ask {edition} assistant', { edition: editionName })
                : t('Ask AI assistant')
            }
            value={inputText}
            onChange={(event) => setInputText(event.currentTarget.value)}
            autoFocus
            rightSection={
              <ActionIcon
                size="lg"
                onClick={handlePromptSubmit}
                disabled={!canSubmit}
                variant="outline"
                color={cv.primary}
                data-tour="function-ai-code-prompt-submit-button"
                aria-label={t('Submit question')}
              >
                <CustomIconWrapper icon="tabler:question-mark" size="xl" />
              </ActionIcon>
            }
            onKeyDown={(event) => {
              if (isSubmitEnter(event)) {
                handlePromptSubmit();
              }
            }}
          />
        </Stack>
      )}
    </Stack>
  );
};
export default SuggestionsSection;
