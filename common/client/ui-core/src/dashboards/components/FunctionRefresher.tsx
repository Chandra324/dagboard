import { memo, useEffect } from 'react';
import { FN_SETTING_REFRESH_NAME } from '@microquant/model/core/utils/constants';
import { refreshMilliseconds } from '@microquant/model/dashboards/utils/refresh-interval';
import { isEqual } from 'lodash-es';

import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

function FunctionRefresher() {
  const refreshOnTick = useDagboardContext((s) => s.refreshOnTick);
  const isViewMode = useLayoutStore(
    (state) => state.dashboardEditMode === undefined
  );

  const functionNodeIdsToRefreshTime = useDagboardContext(
    (s) => {
      const allNodes = s.nodesById;
      return Object.entries(allNodes).reduce(
        (map: Record<string, number>, [nodeId, node]) => {
          if (node.type !== 'function') {
            return map;
          }
          let refreshMs = 0;
          for (const setting of node.settings) {
            const { name, container, type, value } = setting;
            if (
              container === 'scalar' &&
              type === 'int' &&
              name === FN_SETTING_REFRESH_NAME
            ) {
              // A longer interval than setInterval can wait, saved before, refreshes nonstop
              refreshMs = refreshMilliseconds(value);
              break;
            }
          }
          if (refreshMs > 0) {
            map[nodeId] = refreshMs;
          }
          return map;
        },
        {}
      );
    },
    (older, newer) => {
      return isEqual(older, newer);
    }
  );

  useEffect(() => {
    const intervalIds = (
      isViewMode ? Object.entries(functionNodeIdsToRefreshTime) : []
    ).map(([nodeId, refreshMs]) => {
      // Object.entries gives the ids as strings, and the dagboard compares node ids as numbers
      const id = parseInt(nodeId);
      return setInterval(() => {
        refreshOnTick(id);
      }, refreshMs);
    });

    return () => {
      intervalIds.forEach(clearInterval);
    };
  }, [functionNodeIdsToRefreshTime, refreshOnTick, isViewMode]);

  return null;
}

export default memo(FunctionRefresher);
