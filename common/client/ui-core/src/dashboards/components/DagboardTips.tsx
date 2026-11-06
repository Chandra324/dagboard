import { memo } from 'react';

import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import { useTipSetTrigger } from '../../core/tips/useTipsStore.ts';
import { useProvideExplainDagboard } from '../hooks/useExplainDagboard.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

/**
 * The dagboard page's first-use tips: the triggers of the view, edit and Graph sets, and
 * "Explain this dagboard" for the tips and the main menu. A page that only shows the dagboard has
 * neither, since it has no menu and no way to edit. None holds while the dagboard's first compute
 * runs, and the view set's only once it has ended, so no tip covers the results as they come.
 * The view set's doesn't hold on a dagboard with nothing in it, such as a new one with Edit off,
 * whose inputs, results and refresh it would point at with nothing there, and which would use
 * it up before the user opens a dagboard it explains.
 */
function DagboardTips({ viewOnly }: { viewOnly: boolean }) {
  const editMode = useLayoutStore((state) => state.dashboardEditMode);
  const computeStatus = useDagboardContext((s) => s.computeStatus);
  const computed = computeStatus === 'computed';
  const idle = computeStatus !== 'computing';
  const hasNodes = useDagboardContext(
    (s) => Object.keys(s.nodesById).length > 0
  );
  useTipSetTrigger(
    'dagboard-view',
    !viewOnly && computed && hasNodes && editMode === undefined
  );
  useTipSetTrigger(
    'dagboard-edit',
    !viewOnly && idle && editMode !== undefined
  );
  useTipSetTrigger('dagboard-graph', !viewOnly && idle && editMode === 'graph');
  useProvideExplainDagboard(!viewOnly);
  return null;
}

export default memo(DagboardTips);
