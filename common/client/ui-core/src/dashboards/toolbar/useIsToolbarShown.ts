import { useSearch } from '@tanstack/react-router';

import { useShellSlotsIfAny } from '../../core/layouts/main-layout/ShellSlots.tsx';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { useViewOnly } from '../providers/ViewOnlyContext.ts';

/**
 * Whether the toolbar shows above this dagboard: the root dagboard, on a page that
 * leads to editing it, in an edition whose shell asks for it. A report has its own controls instead.
 */
export function useIsToolbarShown(): boolean {
  const { dagboardToolbar = false } = useShellSlotsIfAny();
  const viewOnly = useViewOnly();
  const isRootDagboard = useDagboardContext((s) => s.isRootDagboard);
  const { layout } = useSearch({ strict: false });
  return dagboardToolbar && !viewOnly && isRootDagboard && layout !== 'report';
}
