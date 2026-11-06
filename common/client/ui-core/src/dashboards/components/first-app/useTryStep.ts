import { useEffect } from 'react';

import { useFirstAppStore } from '../../../core/tips/useFirstAppStore.ts';
import { useDagboardContext } from '../../providers/DagboardProvider/DagboardProvider.tsx';

/**
 * The try step's wait, while it `shows`: for the inputs to change from what they are as it shows,
 * and for a run that starts after and ends, so that a run already on its way, such as the chart
 * step's, doesn't count. Then the step is tried.
 */
export function useTryStep(shows: boolean): void {
  // ** global state ** //
  const run = useDagboardContext((s) => s.run);
  // The inputs' values, which the try step waits for the user to change
  const inputs = useDagboardContext((s) =>
    JSON.stringify(
      Object.entries(s.nodesById)
        .filter(([, node]) => node.type === 'inpWidget')
        .map(([nodeId]) => s.widgetValuesById[Number(nodeId)] ?? null)
    )
  );
  const tryFrom = useFirstAppStore((s) => s.tryFrom);
  const tried = useFirstAppStore((s) => s.tried);
  const waitForTry = useFirstAppStore((s) => s.waitForTry);
  const setTried = useFirstAppStore((s) => s.setTried);

  // ** effects ** //
  useEffect(() => {
    if (shows && tryFrom === undefined) waitForTry(inputs, run?.seq ?? 0);
  }, [shows, tryFrom, inputs, run, waitForTry]);

  useEffect(() => {
    if (
      !tried &&
      tryFrom !== undefined &&
      inputs !== tryFrom.inputs &&
      run !== null &&
      run.seq > tryFrom.run &&
      run.endedAt !== undefined
    )
      setTried();
  }, [tried, tryFrom, inputs, run, setTried]);
}
