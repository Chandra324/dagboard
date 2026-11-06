import { forwardRef, memo, useCallback, useEffect, useRef } from 'react';
import {
  PanelGroup as BasePanelGroup,
  type ImperativePanelGroupHandle,
  type PanelGroupProps,
} from 'react-resizable-panels';

import { useResizablePanelContext } from './store/ResizablePanelProvider.tsx';

interface CustomPanelGroupProps extends PanelGroupProps {
  groupId: string;
}

const PanelGroup = forwardRef<
  ImperativePanelGroupHandle,
  CustomPanelGroupProps
>(({ groupId, ...props }, forwardedRef) => {
  // ** global state ** //
  const registerGroup = useResizablePanelContext(
    (state) => state.registerGroup
  );
  const unregisterGroup = useResizablePanelContext(
    (state) => state.unregisterGroup
  );

  // ** local state ** //
  const groupRef = useRef<ImperativePanelGroupHandle | null>(null);

  const refCallback = useCallback(
    (groupApi: ImperativePanelGroupHandle | null) => {
      groupRef.current = groupApi;
    },
    []
  );

  // ** effects ** //
  useEffect(() => {
    if (groupRef.current) {
      registerGroup(groupId, groupRef.current);
    }
    return () => {
      unregisterGroup(groupId);
    };
  }, [groupId, registerGroup, unregisterGroup]);

  return (
    <BasePanelGroup
      ref={(instance) => {
        refCallback(instance);
        if (typeof forwardedRef === 'function') {
          forwardedRef(instance);
        } else if (forwardedRef) {
          forwardedRef.current = instance;
        }
      }}
      autoSaveId={groupId}
      {...props}
    />
  );
});

PanelGroup.displayName = 'PanelGroupWrapper';

export default memo(PanelGroup);
