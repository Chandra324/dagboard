import { t } from '@microquant/model/core/i18n/locale';
import { ScrollArea } from '@mantine/core';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import type { WidgetPlacement } from '../../placement.ts';
import { useNewWidgetModal } from '../useNewWidgetModal.tsx';
import { VizWidgetSelection } from './Selection.tsx';

export const useNewVizWidget = () => {
  const activeTabId = useDagboardContext((s) => s.activeTabId);
  const firstOutputPanelId = useDagboardContext(
    (state) =>
      state.tabsById[activeTabId || state.dashboard.tabIds[0]!]
        ?.outputPanelIds[0] || ''
  );
  const outputPanelsById = useDagboardContext(
    (state) => state.outputPanelsById
  );
  const nodesById = useDagboardContext((state) => state.nodesById);

  return useNewWidgetModal({
    title: t('Viz Brick Selection'),
    SelectionComponent: VizWidgetSelection,
    // The panel the chart goes in, whose widgets it goes under: the selected one, none for
    // a new panel at the end of the tab, or else the active tab's first
    additionalProps: (placement?: WidgetPlacement) => ({
      activeOutputPanel:
        placement && 'tabId' in placement
          ? undefined
          : outputPanelsById[
              placement && 'outputPanelId' in placement
                ? placement.outputPanelId
                : firstOutputPanelId
            ],
      nodesById,
      scrollAreaComponent: () => (
        <ScrollArea.Autosize
          sx={{ '& > :first-of-type': { width: '100%' } }}
          styles={{
            viewport: { '& > :first-of-type': { display: 'block !important' } },
          }}
        />
      ),
    }),
  });
};
