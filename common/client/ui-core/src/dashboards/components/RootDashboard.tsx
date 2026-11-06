import { memo } from 'react';

import { RendererLogger } from '../../core/logging/utils/logger.ts';
import { useIsGraphInPlace } from '../edit-mode/useIsLayoutMode.ts';
import DashboardGraph from '../graph/LazyDashboardGraph.tsx';
import Dashboard from './Dashboard.tsx';
import DashboardRouterBlocker from './DashboardRouterBlocker.tsx';

/**
 * RootDashboard chooses between the graph view and the normal dashboard view: the graph in edit
 * mode's Graph where there's no toolbar, as in studio. Beside the toolbar, Graph shows the graph
 * as a band above the dagboard instead, editable while Edit is on.
 */
function RootDashboard() {
  RendererLogger().info('RootDashboard');
  // ** global state ** //
  const isGraphMode = useIsGraphInPlace();

  return (
    <>
      {isGraphMode ? <DashboardGraph /> : <Dashboard />}
      <DashboardRouterBlocker />
    </>
  );
}

export default memo(RootDashboard);
