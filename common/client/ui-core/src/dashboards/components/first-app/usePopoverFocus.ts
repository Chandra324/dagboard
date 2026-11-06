import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

import { buttonsOf, tabTarget } from './popover-focus.ts';

/**
 * The popover's focus: Tab goes round its buttons, as a tip's do, and once a button picked from
 * inside it is gone, as Back's on the first step, the focus stays in it, on its last button. Its
 * handlers go on the popover.
 */
export function usePopoverFocus(popover: RefObject<HTMLDivElement | null>): {
  onClickCapture: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
} {
  // A button was picked from inside the popover, whose focus it keeps as its step changes
  const keepsFocus = useRef(false);

  // ** effects ** //
  useLayoutEffect(() => {
    if (!keepsFocus.current) return;
    keepsFocus.current = false;
    if (popover.current?.contains(document.activeElement)) return;
    buttonsOf(popover.current).at(-1)?.focus();
  });

  // ** handlers ** //
  const onClickCapture = () => {
    keepsFocus.current = !!popover.current?.contains(document.activeElement);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const buttons = buttonsOf(popover.current);
    if (buttons.length === 0) return;
    event.preventDefault();
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[tabTarget(at, buttons.length, event.shiftKey)]!.focus();
  };

  return { onClickCapture, onKeyDown };
}
