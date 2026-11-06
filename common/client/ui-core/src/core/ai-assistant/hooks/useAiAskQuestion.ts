import type {
  ChatMessageJson,
  GetChatHistoryResponseJson,
  HistoryMessageJson,
} from '@microquant/api-core';
import { numberToTimestamp } from '@microquant/model/core/utils/date-utils';
import { useMutation } from '@tanstack/react-query';
import { v4 as uuid } from 'uuid';

import { useBackend } from '../../backend/BackendProvider.tsx';
import {
  isAiChatRejection,
  THREAD_TOO_LONG,
} from '../../backend/errors.ts';
import { queryClient } from '../../utils/queryClient.tsx';
import useAiChatStore from '../store/useAiChatStore.ts';

/**
 * What `ask` resends when the server doesn't know the thread: the questions and answers shown. A question with no
 * answer after it, such as the one being asked, is left out, since the server keeps a question only with its answer.
 * With none left, it is the question itself, which CreateThread stored.
 */
function historyOf(
  messages: ChatMessageJson[],
  question: string
): HistoryMessageJson[] {
  const history = messages.filter(
    ({ role }, i) =>
      role === 'assistant' ||
      (role === 'user' && messages[i + 1]?.role === 'assistant')
  );
  return history.length > 0 ? history : [{ role: 'user', content: question }];
}

export default function useAiAskQuestion() {
  const { assistant } = useBackend();
  return useMutation({
    mutationFn: ({
      message,
      threadId,
      org,
      model,
    }: {
      message: string;
      threadId: string;
      org: string;
      /** The managed credits' model that answers, or the plan's first without one. */
      model?: string;
    }) => {
      const shown =
        queryClient.getQueryData<GetChatHistoryResponseJson>([
          'chat-history',
          threadId,
        ])?.messages || [];
      const history = historyOf(shown, message);
      return model === undefined
        ? assistant.ask(threadId, message, org, history)
        : assistant.ask(threadId, message, org, history, model);
    },
    onMutate: async ({ message, threadId }) => {
      await queryClient.cancelQueries({ queryKey: ['chat-history', threadId] });
      const previousData = queryClient.getQueryData<GetChatHistoryResponseJson>(
        ['chat-history', threadId]
      );
      const newMessage: ChatMessageJson = {
        role: 'user',
        content: message,
        id: uuid(), // this is not technically correct, but it works as a placeholder
        createdAt: numberToTimestamp(new Date().getTime()), // this is not technically correct, but it works as a placeholder
      };
      queryClient.setQueriesData<GetChatHistoryResponseJson>(
        { queryKey: ['chat-history', threadId] },
        (prev) => ({
          ...prev,
          messages: [...(prev?.messages || []), newMessage],
        })
      );
      return {
        previousData: {
          ...previousData,
          messages: [...(previousData?.messages || []), newMessage],
        },
      };
    },
    onError: async (error, { threadId }, context) => {
      queryClient.setQueriesData<GetChatHistoryResponseJson>(
        { queryKey: ['chat-history', threadId] },
        context?.previousData
      );
      const store = useAiChatStore.getState();
      if (
        store.thread?.id === threadId &&
        (await isAiChatRejection(error, THREAD_TOO_LONG))
      ) {
        store.setThreadTooLong();
      }
    },
    onSuccess: (resp, { threadId }) => {
      const answered = (prev: GetChatHistoryResponseJson | undefined) => ({
        ...prev,
        messages: [...(prev?.messages || []), resp.response!],
      });
      const thread = resp.thread;
      if (!thread?.id || thread.id === threadId) {
        queryClient.setQueriesData<GetChatHistoryResponseJson>(
          { queryKey: ['chat-history', threadId] },
          answered
        );
        return;
      }
      // The server didn't know the thread and started a new one from the history: the conversation moves to it
      queryClient.setQueryData<GetChatHistoryResponseJson>(
        ['chat-history', thread.id],
        {
          ...answered(
            queryClient.getQueryData<GetChatHistoryResponseJson>([
              'chat-history',
              threadId,
            ])
          ),
          thread,
        }
      );
      const store = useAiChatStore.getState();
      if (store.thread?.id === threadId) {
        store.setThread(thread);
      }
      queryClient.removeQueries({
        queryKey: ['chat-history', threadId],
        exact: true,
      });
    },
  });
}
