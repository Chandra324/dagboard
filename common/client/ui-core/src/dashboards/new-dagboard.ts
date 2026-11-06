// A blank new dagboard, as Make's Dagboard starts one. A navigation to the page the user is on
// keeps that page, so on a new dagboard's own page, with a draft the user agreed to discard, the
// page discards it itself (NewDagboardStart), rather than show it as the blank one asked for.
import { create } from 'zustand';

import { leaveThen } from '../core/hooks/useAppRouter.tsx';

/** Whether a blank new dagboard was asked for, which its page hasn't started yet. */
export const useNewDagboardStart = create<{ asked: boolean }>(() => ({
  asked: false,
}));

/**
 * Goes to a blank new dagboard with `go`, which navigates with `ignoreBlocker`, once the user
 * agrees to leave the page's unsaved changes: at once where there are none, and never on Cancel.
 */
export function startNewDagboard(go: () => void) {
  leaveThen(() => {
    useNewDagboardStart.setState({ asked: true });
    go();
  });
}

/** Takes the ask, which the new dagboard's page answers once. */
export function takeNewDagboardStart(): boolean {
  const { asked } = useNewDagboardStart.getState();
  useNewDagboardStart.setState({ asked: false });
  return asked;
}
