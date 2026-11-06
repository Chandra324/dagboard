import { useMemo, useRef } from 'react';
import { isEqual } from 'lodash-es';

/**
 * The boxes, each the same object as before while it doesn't change, so that a memoised box
 * renders again only as its own node does. A graph builds its boxes anew whenever a brick's results
 * or run state change, and every box drew again for each brick of a big dagboard.
 */
export function useStableBoxes<T extends { id: string }>(
  boxes: readonly T[]
): T[] {
  const previous = useRef(new Map<string, T>());
  return useMemo(() => {
    const kept = boxes.map((box) => {
      const before = previous.current.get(box.id);
      return before !== undefined && isEqual(before, box) ? before : box;
    });
    previous.current = new Map(kept.map((box) => [box.id, box]));
    return kept;
  }, [boxes]);
}
