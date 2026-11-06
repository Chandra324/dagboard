import { create } from 'zustand';

import type { DagboardView } from '../graph/useDagboardView.ts';

/**
 * A press of the toolbar's Edit or Graph, of the graph's Expand, or of the split's divider
 * past its end, that shows but isn't made yet: what the toolbar shows once it's
 * made. The page's re-render for the new view takes a few hundred ms, most of it the charts drawn
 * again at their new size, and the browser paints nothing until it's done. So the press paints
 * first: the button flips and shows a spinner, the page a placeholder of the view to come, and the
 * switch follows once that frame has painted.
 */
export interface PendingSwitch {
  /** The button pressed, which shows the spinner */
  button: 'edit' | 'graph' | 'expand';
  editing: boolean;
  graphOn: boolean;
  view: DagboardView;
}

export const useViewSwitch = create<{ pending?: PendingSwitch }>(() => ({}));

/**
 * Shows `pending` at once, and makes the switch with `make` once the next frame has painted it.
 * A press while one is pending does nothing, as the spinner says, so a quick second click can't
 * switch from what the page showed before the first. Says whether it took the press.
 */
export function switchSoon(pending: PendingSwitch, make: () => void): boolean {
  if (useViewSwitch.getState().pending) {
    return false;
  }
  useViewSwitch.setState({ pending });
  afterPaint(() => {
    try {
      make();
    } finally {
      useViewSwitch.setState({ pending: undefined });
    }
  });
  return true;
}

// A timer that the next frame's callback starts runs once that frame has painted. A hidden tab
// paints none, so a later timer runs it anyway.
function afterPaint(run: () => void) {
  let ran = false;
  const once = () => {
    if (!ran) {
      ran = true;
      run();
    }
  };
  requestAnimationFrame(() => setTimeout(once));
  setTimeout(once, 200);
}
