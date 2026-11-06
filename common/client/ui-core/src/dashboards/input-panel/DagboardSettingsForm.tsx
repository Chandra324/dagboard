import { t } from '@microquant/model/core/i18n/locale';
import { modals } from '@mantine/modals';
import type { SubdagboardSelectorJson } from '@microquant/contracts/shared/dagboard';
import { refreshIntervalError } from '@microquant/model/dashboards/utils/refresh-interval';
import type {
  DashboardSettings,
  FunctionNode,
  NodeType,
  WidgetNodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type {
  CommonFormProps,
  FormVariable,
} from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import { UncontrolledCommonForm } from '../../core/common/CommonForm/UncontrolledCommonForm.tsx';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import { useUserSettings } from '../../core/user-settings/hooks/useUserSettings.ts';
import { useUserSettingsMutations } from '../../core/user-settings/hooks/useUserSettingsSaver.ts';
import { withPositions } from './subdagboard-positions.ts';

const SUB_DAGBOARD_POSITION_LABEL = 'Sub Dagboard Position for ';

export const DagboardSettingsForm = ({
  dashboardId,
  bucket,
  refreshOnInputChange,
  automaticRefreshTimeout,
  hideRefreshButton,
  updateDagboardSettings,
  subDagboardSelector,
  nodesWithTargetOutput,
  currentDagboardSettings,
}: {
  /** The dagboard's id, NEW_PAGE_ID until it's saved. */
  dashboardId: string;
  /** The bucket it's saved in, or will be. */
  bucket: string;
  refreshOnInputChange: boolean;
  automaticRefreshTimeout: number;
  hideRefreshButton: boolean;
  updateDagboardSettings: (settings: DashboardSettings) => void;
  subDagboardSelector: SubdagboardSelectorJson[];
  nodesWithTargetOutput: [string, NodeType][];
  currentDagboardSettings: DashboardSettings;
}) => {
  // Whether its last results are kept with it in the workspace's files: a user setting,
  // for a backend with storage, the single-user edition's, and a dagboard that has been saved
  // in the workspace. The setting names the workspace's dagboards by their names alone, so a
  // source's dagboard has none: ticking it there would keep the results of the workspace's
  // dagboard with the same name
  const { storage } = useBackend();
  const { privateBucket } = useScope();
  const keepsResults =
    storage !== undefined &&
    dashboardId !== NEW_PAGE_ID &&
    bucket === privateBucket;
  const { data: resultsKept = false } = useUserSettings(
    (s) => s.committedResults?.includes(dashboardId) ?? false
  );
  const { setResultsCommitted } = useUserSettingsMutations();

  const fields: FormVariable[] = [
    {
      type: 'int',
      container: 'scalar',
      name: 'automaticRefreshTimeout',
      label: t('Automatic refresh interval (seconds), 0 for no refresh'),
      // At most 24 days, which setInterval can wait
      isValid: refreshIntervalError,
    },
    {
      type: 'bool',
      container: 'scalar',
      name: 'refreshOnInputChange',
      label: t('Refresh on input change'),
    },
    {
      type: 'bool',
      container: 'scalar',
      name: 'hideRefreshButton',
      label: t('Hide refresh button'),
    },
  ] as const;

  const initialValues: CommonFormProps<readonly FormVariable[]>['values'] = {
    automaticRefreshTimeout,
    refreshOnInputChange,
    hideRefreshButton,
  };

  if (keepsResults) {
    fields.push({
      type: 'bool',
      container: 'scalar',
      name: 'keepResults',
      label: t('Keep its results with it'),
      info: {
        description:
          t("Saves its last results beside it in the workspace's files, dagboards/<title>.results.json, so a repo shows them before anything runs. Off by default, since results may hold private data."),
      },
    });
    initialValues.keepResults = resultsKept;
  }

  nodesWithTargetOutput.forEach(([nodeId, node]) => {
    const matchingSubdagboardSelector = subDagboardSelector.find(
      (selector) => selector.id === +nodeId
    );

    const fieldName =
      SUB_DAGBOARD_POSITION_LABEL +
        `${nodeId}: ` +
        (node as FunctionNode).functionId || (node as WidgetNodeType).label;

    initialValues[fieldName] =
      matchingSubdagboardSelector?.subdagboardPosition || 'SUBDAGBOARD_NONE';

    fields.push({
      type: 'select',
      container: 'scalar',
      name: fieldName,
      label: t('Sub Dagboard Position for {node}', {
        node: fieldName.slice(SUB_DAGBOARD_POSITION_LABEL.length),
      }),
      creatable: false,
      allowDeselect: false,
      options: [
        {
          label: t('None'),
          value: 'SUBDAGBOARD_NONE',
        },
        {
          label: t('Top'),
          value: 'SUBDAGBOARD_TOP',
        },
        {
          label: t('Left'),
          value: 'SUBDAGBOARD_LEFT',
        },
        {
          label: t('Right'),
          value: 'SUBDAGBOARD_RIGHT',
        },
        {
          label: t('Bottom'),
          value: 'SUBDAGBOARD_BOTTOM',
        },
        // {
        //   label: 'Modal',
        //   value: DashboardSubdagboardPosition.SUBDAGBOARD_MODAL,
        // },
      ],
    });
  });

  return (
    <UncontrolledCommonForm
      fields={fields}
      initialValues={initialValues}
      onSubmit={({
        refreshOnInputChange,
        automaticRefreshTimeout,
        hideRefreshButton,
        keepResults,
        ...rest
      }) => {
        updateDagboardSettings({
          ...currentDagboardSettings,
          refreshOnInputChange: refreshOnInputChange as boolean,
          automaticRefreshTimeout: automaticRefreshTimeout as number,
          hideRefreshButton: hideRefreshButton as boolean,
          subdagboardSelector: withPositions(
            subDagboardSelector,
            Object.entries(rest).map(([label, position]) => ({
              id: +label.replace(SUB_DAGBOARD_POSITION_LABEL, '').split(':')[0]!,
              subdagboardPosition:
                position as SubdagboardSelectorJson['subdagboardPosition'],
            }))
          ),
        });
        // Saved at once, as a user setting, while the rest waits for the dagboard's save
        if (keepsResults && keepResults !== resultsKept) {
          setResultsCommitted(dashboardId, keepResults as boolean);
        }
        modals.closeAll();
      }}
    />
  );
};
