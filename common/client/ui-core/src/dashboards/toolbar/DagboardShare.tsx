import { useEffect } from 'react';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';

import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import useReportModeControls from '../components/print-mode/hooks/useReportModeControls.ts';
import { requestReportPrint } from '../components/print-mode/hooks/useReportPrint.ts';
import {
  requestScreenPrint,
  type ScreenPrintRequest,
} from '../components/print-mode/hooks/useScreenPrint.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { closeShareDialog, useShareDialogStore } from './share-dialog.ts';
import { ShareDialog } from './ShareDialog.tsx';

/** The function ids of the bricks among nodes, once each, in their order. */
function dagboardFunctions(nodes: Record<string, NodeType>): string[] {
  const ids = Object.values(nodes).flatMap((node) =>
    node.type === 'function' ? [node.functionId] : []
  );
  return [...new Set(ids)];
}

/**
 * The open dagboard's Share dialog, on its page in both editions, which the toolbar's Share and the
 * right-click menu's Share… open. Its PDF tab prints the dagboard as the screen shows it,
 * lays it out as its report, which then prints, or opens the report's layout to
 * edit: the menus' View Report and Edit Report are gone, so it's the one way to the report.
 */
export function DagboardShare({ name }: { name: string }) {
  // ** global state ** //
  const opened = useShareDialogStore((state) => state.opened);
  const tab = useShareDialogStore((state) => state.tab);
  const isDirty = useDagboardContext((s) => s.isDirty);
  const org = useDagboardContext((s) => s.dashboard.org);
  const bucket = useDagboardContext((s) => s.dashboard.bucket);
  const nodesById = useDagboardContext((s) => s.nodesById);
  const setDashboardEditMode = useLayoutStore(
    (state) => state.setDashboardEditMode
  );
  const { enterReportMode } = useReportModeControls();

  // ** effects ** //
  // Another dagboard's page opens with it closed
  useEffect(() => closeShareDialog, []);

  // ** handlers ** //
  // Opens the report, which then prints once it's ready
  const printReport = () => {
    enterReportMode();
    setDashboardEditMode(undefined);
    requestReportPrint();
  };
  // Prints the layout on screen, out of edit mode, once it's ready
  const printScreen = (request: ScreenPrintRequest) => {
    setDashboardEditMode(undefined);
    requestScreenPrint(request);
  };
  // Opens the report in edit mode, where Page Setup is
  const editReport = () => {
    setDashboardEditMode('layout');
    enterReportMode();
  };

  return (
    <ShareDialog
      dagboard={name}
      unsaved={isDirty}
      place={{ org, bucket }}
      functions={dagboardFunctions(nodesById)}
      opened={opened}
      tab={tab}
      onClose={closeShareDialog}
      onSave={printScreen}
      onReport={printReport}
      onEditReport={editReport}
    />
  );
}
