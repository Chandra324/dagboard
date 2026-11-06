import type { AssistantCredits } from '@microquant/api-core';
import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';

import { useBackend } from '../../backend/BackendProvider.tsx';

export const assistantCreditsKey = (org: string) => ['assistant-credits', org];

/**
 * The managed AI credits that the questions asked in `org` are charged to: null when
 * they aren't, as with the org's own engine, and no data for a backend without credits, or while
 * they can't be read. They're read again as the panel shows, and after each answer.
 */
export function useAssistantCredits(org: string) {
  const { assistant } = useBackend();
  return useQuery<AssistantCredits | null>({
    queryKey: assistantCreditsKey(org),
    queryFn: async () => (await assistant.credits?.(org)) ?? null,
    enabled: assistant.credits !== undefined,
    retry: false,
    staleTime: 0,
  });
}

interface AssistantCreditsState {
  /** The model the user picked, by its id on the rate card, or none for the plan's first. */
  model: string | undefined;
  /** What each answer cost, by its message's id, for the answers given since the app opened. */
  costs: Record<string, number>;
  /**
   * The org whose question was refused because its credits ran out, until they're read as available
   * again. Only the assistant knows that the credits apply, since a user who can't read the org's
   * own engine reads the credits all the same.
   */
  ranOutIn: string | undefined;
  pick: (model: string | undefined) => void;
  setCost: (answer: string, credits: number) => void;
  setRanOutIn: (org: string | undefined) => void;
}

/** What the user picked and saw of the credits, which outlives the panel. */
export const useAssistantCreditsStore = create<AssistantCreditsState>(
  (set) => ({
    model: undefined,
    costs: {},
    ranOutIn: undefined,
    pick: (model) => set({ model }),
    setCost: (answer, credits) =>
      set((state) => ({ costs: { ...state.costs, [answer]: credits } })),
    setRanOutIn: (ranOutIn) => set({ ranOutIn }),
  })
);
