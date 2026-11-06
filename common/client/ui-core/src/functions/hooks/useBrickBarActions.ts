import { useEffect } from 'react';

import { useBrickBarStore, type BrickBarActions } from '../components/brick-bar.ts';

/**
 * Gives the top bar the brick page's buttons, where the navbar takes the header's place, on each
 * render, as their states are new each time, and takes them back once the page closes. A page
 * with the header keeps them in the run section's bar.
 */
export function useBrickBarActions(actions: BrickBarActions) {
  useEffect(() => {
    useBrickBarStore.setState({ actions });
  });
  useEffect(() => () => useBrickBarStore.setState({ actions: undefined }), []);
}
