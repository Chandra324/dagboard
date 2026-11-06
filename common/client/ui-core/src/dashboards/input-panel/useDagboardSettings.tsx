import { t } from '@microquant/model/core/i18n/locale';
import { modals } from '@mantine/modals';

import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { DagboardSettingsForm } from './DagboardSettingsForm.tsx';

export const useDagboardSettings = () => {
  const dashboardId = useDagboardContext((s) => s.dashboard.id);
  const bucket = useDagboardContext((s) => s.dashboard.bucket);
  const currentDagboardSettings = useDagboardContext(
    (s) => s.dashboard.settings
  );
  const refreshOnInputChange = useDagboardContext(
    (s) => s.dashboard.settings.refreshOnInputChange
  );
  const hideRefreshButton = useDagboardContext(
    (s) => s.dashboard.settings.hideRefreshButton
  );
  const automaticRefreshTimeout = useDagboardContext(
    (s) => s.dashboard.settings.automaticRefreshTimeout
  );
  const updateDagboardSettings = useDagboardContext(
    (s) => s.updateDagboardSettings
  );
  const subDagboardSelector = useDagboardContext(
    (s) => s.dashboard.settings.subdagboardSelector
  );
  const nodesById = useDagboardContext((s) => s.nodesById);
  const nodesWithTargetOutput = Object.entries(nodesById).filter(([, node]) =>
    node.outputs.some((output) => output.name === '_target')
  );

  return () => {
    modals.open({
      title: t('Dagboard settings'),
      children: (
        <DagboardSettingsForm
          dashboardId={dashboardId}
          bucket={bucket}
          refreshOnInputChange={refreshOnInputChange}
          automaticRefreshTimeout={automaticRefreshTimeout}
          updateDagboardSettings={updateDagboardSettings}
          subDagboardSelector={subDagboardSelector}
          nodesWithTargetOutput={nodesWithTargetOutput}
          hideRefreshButton={hideRefreshButton}
          currentDagboardSettings={currentDagboardSettings}
        />
      ),
    });
  };
};
