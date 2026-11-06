import { useEffect, useState } from 'react';

import { POLL_MS } from '../../../core/tips/useTipPlacement.ts';

/**
 * Where the open list's option whose name has `option` is, while there's one, every POLL_MS. An
 * option that isn't drawn, as in a closed list kept in the page, has no ring.
 */
export function useOptionRect(option: string | undefined): DOMRect | undefined {
  const [rect, setRect] = useState<DOMRect>();
  useEffect(() => {
    const look = () => {
      const found =
        option === undefined
          ? undefined
          : [...document.querySelectorAll('[role="option"]')]
              .filter((element) => element.textContent?.includes(option))
              .map((element) => element.getBoundingClientRect())
              .find(({ width, height }) => width > 0 && height > 0);
      setRect((previous) =>
        previous !== undefined &&
        found !== undefined &&
        (['top', 'left', 'width', 'height'] as const).every(
          (side) => previous[side] === found[side]
        )
          ? previous
          : found
      );
    };
    look();
    if (option === undefined) return;
    const timer = setInterval(look, POLL_MS);
    return () => clearInterval(timer);
  }, [option]);
  return rect;
}
