import type { ChatThreadJson } from '@microquant/api-core';
import { create } from 'zustand';

interface AiChatStoreState {
  thread: ChatThreadJson | undefined;
  /** The thread is too long to ask in, so the next question starts a new one. */
  threadTooLong: boolean;
  /** A question for the panel to ask in a new thread, such as "Explain this dagboard"'s, until it's asked. */
  pendingQuestion: string | undefined;
  /** What the panel says under the pending question while the assistant isn't ready, if anything. */
  pendingNote: string | undefined;
  setThread: (threadId: ChatThreadJson | undefined) => void;
  setThreadTooLong: () => void;
  askInNewThread: (question: string, note?: string) => void;
  clearPendingQuestion: () => void;
}

const useAiChatStore = create<AiChatStoreState>((set) => ({
  thread: undefined,
  threadTooLong: false,
  pendingQuestion: undefined,
  pendingNote: undefined,
  setThread: (thread) => set(() => ({ thread, threadTooLong: false })),
  setThreadTooLong: () => set(() => ({ threadTooLong: true })),
  askInNewThread: (pendingQuestion, pendingNote) =>
    set(() => ({
      thread: undefined,
      threadTooLong: false,
      pendingQuestion,
      pendingNote,
    })),
  clearPendingQuestion: () =>
    set(() => ({ pendingQuestion: undefined, pendingNote: undefined })),
}));

export default useAiChatStore;
