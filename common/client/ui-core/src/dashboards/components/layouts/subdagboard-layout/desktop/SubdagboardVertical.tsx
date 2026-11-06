import type { ReactNode } from 'react';
import { t } from '@microquant/model/core/i18n/locale';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';

import { DashboardResizeHandle } from '../../DashboardResizeHandle.tsx';

interface SubdagboardVerticalProps {
  top: ReactNode;
  bottom: ReactNode;
  rootDashboardId: string;
  index: number;
  hideTop?: boolean;
  hideBottom?: boolean;
}

const SubdagboardVertical = ({
  top,
  bottom,
  rootDashboardId,
  index,
  hideTop = false,
  hideBottom = false,
}: SubdagboardVerticalProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return (
    <PanelGroup
      direction="vertical"
      autoSaveId={`${rootDashboardId}-vertical-${index}`}
    >
      <Panel
        id={`${rootDashboardId}-vertical-${index}-top-panel`}
        hidden={hideTop}
      >
        {top}
      </Panel>
      <PanelResizeHandle
        aria-label={t('Resize the upper and the lower part')}
        style={{
          width: '100%',
          height: 'var(--mantine-spacing-md)',
        }}
        hidden={hideTop || hideBottom}
      >
        <DashboardResizeHandle orientation="horizontal" />
      </PanelResizeHandle>
      <Panel
        id={`${rootDashboardId}-vertical-${index}-bottom-panel`}
        hidden={hideBottom}
      >
        {bottom}
      </Panel>
    </PanelGroup>
  );
};
export default SubdagboardVertical;
