import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import { useIsToolbarShown } from '../toolbar/useIsToolbarShown.ts';

/**
 * Whether the dagboard's widgets are editable in place: while Edit is on, with Graph on
 * too where the graph is a band above them, as beside the toolbar. Elsewhere, as in studio, edit
 * mode's Graph shows the graph in the dagboard's place.
 */
export function useIsLayoutMode(): boolean {
  const editMode = useLayoutStore((state) => state.dashboardEditMode);
  const graphIsBand = useIsToolbarShown();
  return editMode === 'layout' || (editMode === 'graph' && graphIsBand);
}

/** Whether edit mode's Graph shows the graph in the dagboard's place, where it has no band. */
export function useIsGraphInPlace(): boolean {
  const editMode = useLayoutStore((state) => state.dashboardEditMode);
  const graphIsBand = useIsToolbarShown();
  return editMode === 'graph' && !graphIsBand;
}

/**
 * Whether edit mode shows the layout alone, with Graph off, in either edition: where nothing else
 * lists the dagboard's bricks, so the ƒx tab does
 */
export function useIsLayoutOnly(): boolean {
  return useLayoutStore((state) => state.dashboardEditMode === 'layout');
}
