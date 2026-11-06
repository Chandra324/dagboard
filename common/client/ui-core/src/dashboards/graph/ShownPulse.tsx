import { useReducedMotion } from '@mantine/hooks';

import classes from './show-in-graph.module.css';
import { pulseEnded, useShownPulse } from './show-in-graph.ts';

/**
 * A failed box's one pulse as Show in graph brings it into view, over the box, which is
 * positioned. With reduced motion, there's none, and the selection's ring shows alone.
 */
export function ShownPulse({ nodeId }: { nodeId: number }) {
  const pulse = useShownPulse(nodeId);
  const reducedMotion = useReducedMotion();
  if (pulse === 0 || reducedMotion) {
    return null;
  }
  return (
    <span
      key={pulse}
      className={classes.pulse}
      aria-hidden
      data-tour="graph-node-pulse"
      onAnimationEnd={() => pulseEnded(nodeId)}
    />
  );
}
