import { useEffect, useRef, useState } from 'react';

// After Mantine's own return, which waits 10 ms, so the two never pull the focus apart
const RETURN_DELAY = 20;

/**
 * Gives the keyboard focus back, once a dialog that mounted open closes or unmounts, to what had
 * it as the dialog first rendered: the button that opened it, most often.
 *
 * Mantine's Modal records what to give the focus back to as its `opened` turns true, which a
 * Modal that mounts already open never sees, and it drops its return when it unmounts within
 * 10 ms of closing, as a dialog shown only while it's open does. Either way the focus fell to the
 * page, and the next Tab started again from its top.
 *
 * `opened` is the dialog's own: a dialog that mounts closed records nothing, since Mantine gives
 * the focus back itself. After the first close, Mantine's return handles every later one.
 * Nothing moves when the focus has already gone somewhere on the page, or when what had it is gone.
 */
export function useFocusReturnOnMount(opened = true): void {
  const [from] = useState(() =>
    opened && typeof document !== 'undefined' ? document.activeElement : null
  );
  const returned = useRef(false);

  useEffect(() => {
    if (opened || returned.current) return;
    returned.current = true;
    giveFocusBack(from);
  }, [opened, from]);

  useEffect(
    () => () => {
      if (!returned.current) giveFocusBack(from);
    },
    [from]
  );
}

// What still has the focus in a dialog as it closes, and keeps it while the dialog fades out,
// gives it back too, as with Mantine's return
function giveFocusBack(to: Element | null) {
  if (!(to instanceof HTMLElement) || to === document.body) return;
  const active = document.activeElement;
  const atClose = active?.closest('[role="dialog"]') ? active : null;
  window.setTimeout(() => {
    const active = document.activeElement;
    const lost =
      active === null ||
      active === document.body ||
      active === atClose ||
      !active.isConnected;
    if (lost && to.isConnected && active !== to) to.focus({ preventScroll: true });
  }, RETURN_DELAY);
}
