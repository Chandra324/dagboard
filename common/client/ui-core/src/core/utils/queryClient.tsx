import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 mins
      // this value may need to be updated see https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient#cache-busting
      gcTime: 10 * 60 * 1000, // 10 mins
      refetchOnWindowFocus: false,
    },
  },
});

// The assistant's conversations stay for the page's life, and only here: when the server forgets a thread, its
// messages are resent from them (useAiAskQuestion). They aren't persisted, so a reload starts a new conversation.
queryClient.setQueryDefaults(['chat-history'], {
  staleTime: Infinity,
  gcTime: Infinity,
});
