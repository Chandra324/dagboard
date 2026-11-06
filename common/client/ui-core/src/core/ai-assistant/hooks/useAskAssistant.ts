import { useCallback } from 'react';

import type { Convertible } from '../../code-import/conversion.ts';
import { usePanelConversion } from '../../code-import/usePanelConversion.ts';
import { useRightDrawer } from '../../layouts/main-layout/drawers/drawer-store.ts';
import { useShellSlotsIfAny } from '../../layouts/main-layout/ShellSlots.tsx';
import useAiChatStore from '../store/useAiChatStore.ts';

// For an edition whose assistant needs nothing first
const useAlwaysReady = () => true;

/** Whether the app offers its own assistant, as the edition's `assistant` slot says. */
export function useHasAssistant(): boolean {
  return useShellSlotsIfAny().assistant !== false;
}

/** Whether the assistant can take questions: once the edition's `assistantSetup` is ready, or always without one. */
export function useAssistantReady(): boolean {
  const { assistantSetup } = useShellSlotsIfAny();
  return (assistantSetup?.useReady ?? useAlwaysReady)();
}

/** Whether the edition's `assistantSetup` shows in place of the assistant's input, until it's ready. */
export function useAssistantNeedsSetup(): boolean {
  const { assistantSetup } = useShellSlotsIfAny();
  const ready = useAssistantReady();
  return !ready && assistantSetup !== undefined;
}

/**
 * Opens the assistant's panel and asks `question` there, in a new conversation, as if the user had typed it. Only
 * while `useAssistantReady()`: until then the panel shows the question waiting, with `note` under it if given, and
 * asks it once it can take questions.
 */
export function useAskAssistant(): (question: string, note?: string) => void {
  const open = useRightDrawer((state) => state.open);
  const askInNewThread = useAiChatStore((state) => state.askInNewThread);
  return useCallback(
    (question, note) => {
      // In place of a conversion the panel shows
      usePanelConversion.getState().clear();
      askInNewThread(question, note);
      open();
    },
    [askInNewThread, open]
  );
}

/**
 * Opens the assistant's panel on the conversion of `picked`, the files and the prompt that the
 * single-user prompt holds, in place of the conversation, and a new conversation after it.
 * Until `useAssistantReady()`, it waits, with `note` under it if given, then it runs there, and its
 * review opens from the panel.
 */
export function useConvertInAssistant(): (
  picked: Convertible,
  note?: string
) => void {
  const open = useRightDrawer((state) => state.open);
  return useCallback(
    (picked, note) => {
      useAiChatStore.setState({
        thread: undefined,
        threadTooLong: false,
        pendingQuestion: undefined,
        pendingNote: undefined,
      });
      usePanelConversion.getState().ask(picked, note);
      open();
    },
    [open]
  );
}

/** Opens the assistant's panel, which shows what the assistant needs first, such as the key form, until it's ready. */
export function useOpenAssistant(): () => void {
  return useRightDrawer((state) => state.open);
}
