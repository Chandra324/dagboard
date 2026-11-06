import type { ErrorValue } from '@microquant/model/dashboards/types/DashboardWrapper';
import {
  ERROR_CODE_MISSING_INPUT,
  ERROR_CODE_PARENT_ERROR,
} from '@microquant/model/dashboards/utils/converters/error-converter';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';

export function useDagErrorsByNodeId() {
  return useDagboardContext(
    (s) => {
      const errorsByNodeId: Record<string, ErrorValue> = {};
      Object.entries(s.valuesByNodeId).forEach(([nodeIdStr, value]) => {
        const error = value.error;
        const nodeId = +nodeIdStr;
        if (error) {
          let ignoreError = false;
          if (error.code === ERROR_CODE_PARENT_ERROR) {
            ignoreError = true;
          } else if (error.code === ERROR_CODE_MISSING_INPUT) {
            // only ignore if the input that feeds this erroneous node is an input widget
            // input widgets will display a required error themselves and thus don't need to be displayed on the banner.
            // The error's details name them, as its message does in English, which a server's own message may be
            const matches = new RegExp(
              '^Input field "(.*)".*"(.*)".*"(.*)"$'
            ).exec(error.msg);
            const targetSlotKey = error.details?.['input_key'] ?? matches?.[1];
            const sourceSlotIdStr = error.details?.['source'] ?? matches?.[2];
            const sourceSlotKey = error.details?.['source_key'] ?? matches?.[3];
            if (
              targetSlotKey !== undefined &&
              sourceSlotIdStr !== undefined &&
              sourceSlotKey !== undefined
            ) {
              const sourceSlotId = +sourceSlotIdStr;
              const edge = s.edges.find(
                (e) =>
                  e.targetNodeId === nodeId &&
                  e.targetVariableName === targetSlotKey &&
                  e.sourceNodeId === sourceSlotId &&
                  e.sourceVariableName === sourceSlotKey
              );
              if (edge) {
                const sourceNode = s.nodesById[sourceSlotId];
                if (sourceNode?.type === 'inpWidget') {
                  ignoreError = true;
                }
              }
            }
          }
          if (!ignoreError) {
            errorsByNodeId[nodeId] = error;
          }
        }
      });
      return errorsByNodeId;
    },
    (v1, v2) => {
      return JSON.stringify(v1) === JSON.stringify(v2);
    }
  );
}
