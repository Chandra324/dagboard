import { t } from '@microquant/model/core/i18n/locale';
import type { ReactNode } from 'react';
import {
  Box,
  getThemeColor,
  Group,
  Stack,
  Text,
  useMantineTheme,
} from '@mantine/core';
import type { ChatMessageJson } from '@microquant/api-core';

import { creditsText } from '../credits/credits.ts';
import { pageOf } from '../store/useAssistantPageStore.ts';
import { AssistantOperations } from './AssistantOperations.tsx';
import { AssistantResponse } from './AssistantResponse.tsx';
import classes from './QuestionsAndAnswers.module.css';

interface QuestionsAndAnswersProps {
  messages: ChatMessageJson[];
  isLoading: boolean;
  /** A line from the assistant after the messages, such as why a question waits. */
  note?: string;
  /** What answers cost in managed AI credits, by their ids, shown under them. */
  costs?: Record<string, number>;
  /** What comes last, such as what the assistant needs first. */
  children?: ReactNode;
}

/**
 * The conversation, from the top: each question in a
 * bubble of the primary button's colour, the ink in the single-user app, under the page it was asked
 * beside, and each answer as what it made, one checked step each, then its text in a light
 * bubble.
 */
export const QuestionsAndAnswers = ({
  messages,
  isLoading,
  note,
  costs = {},
  children,
}: QuestionsAndAnswersProps) => {
  // ** global state ** //
  const theme = useMantineTheme();

  // ** local state ** //

  // ** local vars ** //
  const questionColor = getThemeColor(
    theme.components.Button?.defaultProps?.color,
    theme
  );

  // ** handlers ** //
  return (
    // The scroll area's offset for its scrollbar is the rest of the right's room
    <Stack gap={14} pt={16} pb={16} pl={18} pr={6}>
      {messages.map((chat, index) => {
        if (chat.role === 'user') {
          // With the page it was asked beside above it, as a caption
          const { question, page } = pageOf(chat.content ?? '');
          return (
            <Stack key={index} gap={4} align="flex-end">
              {page && (
                <Text size="xs" c="dimmed" data-testid="question-page">
                  {t('About {title}', { title: page.title })}
                </Text>
              )}
              <Text className={classes.question} bg={questionColor}>
                {question}
              </Text>
            </Stack>
          );
        }
        if (chat.role === 'assistant') {
          const cost = chat.id ? costs[chat.id] : undefined;
          return (
            <Stack key={index} gap="sm">
              {!!chat.operations?.length && (
                <AssistantOperations operations={chat.operations} />
              )}
              <Box className={classes.answer}>
                <AssistantResponse chat={chat.content!} />
              </Box>
              {cost !== undefined && (
                <Text size="xs" c="dimmed" mt={-6} data-testid="answer-cost">
                  {t('This answer used {credits}', { credits: creditsText(cost) })}
                </Text>
              )}
            </Stack>
          );
        }
        return null;
      })}
      {isLoading && (
        <Group gap={10} wrap="nowrap" className={classes.working}>
          <span className={classes.dot} aria-hidden />
          {t('Working on it…')}
        </Group>
      )}
      {note !== undefined && <Text className={classes.answer}>{note}</Text>}
      {children}
    </Stack>
  );
};
