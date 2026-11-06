import { useMutation } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';

export default function useAiChatThreadCreator() {
  const { assistant } = useBackend();
  return useMutation({
    mutationFn: async (initialMessage: string) => {
      return assistant.createThread(initialMessage).then((r) => r.thread);
    },
  });
}
