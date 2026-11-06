import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';

export default function useAiChatHistory(threadId: string | undefined) {
  const { assistant } = useBackend();
  return useQuery({
    queryKey: ['chat-history', threadId],
    queryFn: () => assistant.history(threadId!),
    enabled: threadId !== undefined,
  });
}
