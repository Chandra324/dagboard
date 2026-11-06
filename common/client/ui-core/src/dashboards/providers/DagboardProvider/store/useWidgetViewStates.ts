import type {
  SelectionResets,
  ViewStates,
} from '@microquant/widgets/shared/view-state.ts';
import { useMemo } from 'react';

import type { DagboardStore } from './dagboard-store.ts';

/**
 * What the widgets of the store's dagboard keep beside it, new with each store: what viewers
 * change in the widgets, and how to clear their selections
 */
export function useWidgetViewStates(store: DagboardStore) {
  // What viewers change in the widgets, such as a drill-down table's expanded groups, which
  // outlives the widgets when the dagboard draws them anew, as it does for its report
  const viewStates = useMemo<ViewStates>(() => new Map(), [store]);
  // How to clear the widgets' selections, such as a chart's zoom, from a brick's error
  const selectionResets = useMemo<SelectionResets>(() => new Map(), [store]);
  return { viewStates, selectionResets };
}
