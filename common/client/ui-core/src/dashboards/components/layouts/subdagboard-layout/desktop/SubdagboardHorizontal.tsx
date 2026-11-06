import type { ReactNode } from 'react';
import { t } from '@microquant/model/core/i18n/locale';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';

import { DashboardResizeHandle } from '../../DashboardResizeHandle.tsx';

interface SubdagboardHorizontalProps {
  left: ReactNode;
  right: ReactNode;
  rootDashboardId: string;
  index: number;
  hideRight?: boolean;
  hideLeft?: boolean;
}

const SubdagboardHorizontal = ({
  left,
  right,
  rootDashboardId,
  index,
  hideRight = false,
  hideLeft = false,
}: SubdagboardHorizontalProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return (
    <PanelGroup
      direction="horizontal"
      autoSaveId={`${rootDashboardId}-vertical-${index}`}
    >
      <Panel
        id={`${rootDashboardId}-vertical-${index}-top-panel`}
        hidden={hideLeft}
      >
        {left}
      </Panel>
      <PanelResizeHandle
        aria-label={t('Resize the left and the right part')}
        hidden={hideRight || hideLeft}
      >
        <DashboardResizeHandle />
      </PanelResizeHandle>
      <Panel
        id={`${rootDashboardId}-vertical-${index}-bottom-panel`}
        hidden={hideRight}
      >
        {right}
      </Panel>
    </PanelGroup>
  );
};
export default SubdagboardHorizontal;
