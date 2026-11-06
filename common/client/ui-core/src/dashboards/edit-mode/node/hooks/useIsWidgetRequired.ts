import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';

export function useIsWidgetRequired(widgetId: number) {
  return useDagboardContext((s) => {
    let isRequired = false;
    for (const edge of s.edges) {
      if (edge.sourceNodeId === widgetId) {
        const targetNode = s.nodesById[edge.targetNodeId];
        if (targetNode) {
          const targetNodeInput = targetNode.inputs.find(
            (i) => i.name === edge.targetVariableName
          );
          // if the input does not have a default value, it is not optional (ie. it is required)
          if (targetNodeInput && targetNodeInput.defaultValue === undefined) {
            isRequired = true;
            break;
          }
        }
      }
    }
    return isRequired;
  });
}
