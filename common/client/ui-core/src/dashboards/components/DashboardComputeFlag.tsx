import { useEffect, useState } from 'react';
import { useTimeout } from '@mantine/hooks';

import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

/**
 * Monitors the isComputing state, and appends an id to notify the pdf generator when computation is complete.
 * #snapshot-shown appears once the dagboard shows its snapshot's values.
 */
const DashboardComputeFlag = () => {
  // ** global state ** //
  const isComputed = useDagboardContext((s) => s.computeStatus === 'computed');
  const snapshotShown = useDagboardContext((s) => s.snapshotShown);

  // ** local state ** //
  const [showId, setShowId] = useState(false);
  const { start, clear } = useTimeout(() => setShowId(true), 2000);

  // ** local vars ** //

  // ** handlers ** //

  // ** effects ** //
  useEffect(() => {
    if (isComputed) {
      start();
    }

    return () => clear();
  }, [isComputed, start, clear]);

  return (
    <>
      <div id={showId ? 'finished-computing' : undefined} />
      {snapshotShown && <div id="snapshot-shown" />}
    </>
  );
};
export default DashboardComputeFlag;
