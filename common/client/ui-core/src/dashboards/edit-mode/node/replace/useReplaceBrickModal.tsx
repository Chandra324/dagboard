import { t } from '@microquant/model/core/i18n/locale';
import { modals } from '@mantine/modals';
import type { FunctionNode } from '@microquant/model/dashboards/types/DashboardWrapper';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { ReplaceBrickDialog } from './ReplaceBrickDialog.tsx';

const REPLACE_BRICK_MODAL_ID = 'replace-brick';

/**
 * Opens Replace brick… on the function node `nodeId`, or, with `synced`, the out-of-sync
 * fix's mapping onto the brick's new slots. A replace is one edit, which Discard changes undoes.
 */
export const useReplaceBrickModal = () => {
  const nodesById = useDagboardContext((s) => s.nodesById);
  const edges = useDagboardContext((s) => s.edges);
  const nodeAliases = useDagboardContext((s) => s.nodeAliases);
  const replaceBrick = useDagboardContext((s) => s.replaceBrick);
  const bucket = useDagboardContext((s) => s.dashboard.bucket);

  return (nodeId: number, synced?: FunctionNode) => {
    modals.open({
      modalId: REPLACE_BRICK_MODAL_ID,
      title: synced ? t('Map the changed inputs and outputs') : t('Replace brick'),
      size: 'xl',
      closeOnClickOutside: false,
      children: (
        <ReplaceBrickDialog
          nodeId={nodeId}
          wiring={{ nodesById, edges, nodeAliases }}
          bucket={bucket}
          synced={synced}
          onReplace={(nodeIds, node, mapping) => {
            replaceBrick(nodeIds, node, mapping);
            modals.close(REPLACE_BRICK_MODAL_ID);
          }}
          onCancel={() => modals.close(REPLACE_BRICK_MODAL_ID)}
        />
      ),
    });
  };
};
