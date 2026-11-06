import { modals } from '@mantine/modals';
import type { NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { ViewNodeData } from '../ViewNodeData.tsx';

export const useNodeDebuggerModal = () => {
  // ** global state ** //
  const readNodes = useDagboardContext((s) => s.readNodes);

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  const openDebugger = async (selectedNode: NodeType, nodeId?: number) => {
    if (nodeId === undefined) {
      return;
    }

    // a compute may have left the node out of its answer
    const { valuesByNodeId, resultsByNodeId } = await readNodes([nodeId]);
    // inputs
    const nodeInputs = valuesByNodeId[nodeId];
    // outputs
    const nodeOutputs = resultsByNodeId[nodeId];

    modals.open({
      title:
        nodeId +
        `: ${selectedNode.type === 'function' ? selectedNode.functionId : selectedNode.subType}`,
      size: '99vw',
      children: (
        <ViewNodeData
          nodeId={nodeId}
          node={selectedNode}
          inputs={nodeInputs}
          outputs={nodeOutputs}
        />
      ),
      styles: {
        body: {
          position: 'relative',
          minHeight: '80vh',
        },
      },
    });
  };

  return openDebugger;
};
