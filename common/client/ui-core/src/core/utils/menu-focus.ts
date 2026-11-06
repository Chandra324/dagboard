// A menu whose items open dialogs: the item is gone once the menu closes, so a dialog that
// gives the focus back to what had it when it opened would give it to nothing, and the next Tab
// would start again from the top of the page.
import type { MouseEvent, RefObject } from 'react';

/**
 * A click handler, for the capture phase of a menu's dropdown, that gives the focus to the menu's
 * target as an item is chosen, before the item's own click opens its dialog, so that the dialog
 * gives the focus back to the target when it closes.
 */
export function focusTargetOnItem(target: RefObject<HTMLElement | null>) {
  return (event: MouseEvent<HTMLElement>) => {
    const item = (event.target as Element).closest('[data-menu-item]');
    if (item && !item.hasAttribute('data-disabled')) {
      target.current?.focus({ preventScroll: true });
    }
  };
}
