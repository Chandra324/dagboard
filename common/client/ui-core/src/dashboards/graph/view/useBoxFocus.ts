// The focus and the keys on our own graph view's boxes: one box is the tab stop, the last one
// focused, the arrow keys move the focus along the wires, Enter or Space click a box, and the box
// the focus reaches comes into view.
import {
  useMemo,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from 'react';
import { withBrowserModifier } from '@microquant/ui-kit/core/utils/browser-keys.ts';

import type { Rect } from './geometry.ts';
import { isArrowKey, nextBox } from './navigation.ts';
import { useLatest } from './useLatest.ts';
import type { BoxProps, ViewBox, ViewWire } from './view-types.ts';

interface BoxFocusOptions {
  /** The pane, which holds the boxes' elements */
  pane: RefObject<HTMLDivElement | null>;
  boxes: ViewBox[];
  wires: ViewWire[];
  byId: ReadonlyMap<string, ViewBox>;
  /** The boxes' role: a button each, or a group of controls, as the editor's are */
  role: BoxProps['role'];
  /** A box clicked, or Enter or Space on it */
  onClick: (id: string) => void;
  bringIntoView: (rect: Rect) => void;
}

/**
 * The boxes' tab stop, and the props of each box's element. One set of handlers serves every box,
 * which reads its id from its element.
 */
export function useBoxFocus(options: BoxFocusOptions) {
  const { boxes, byId, role, bringIntoView } = options;
  const latest = useLatest(options);
  // The box that Tab reaches, the last one focused
  const [current, setCurrent] = useState<string>();
  const tabStop = current !== undefined && byId.has(current) ? current : boxes[0]?.id;

  const handlers = useMemo(() => {
    const idOf = (event: { currentTarget: Element }) =>
      event.currentTarget.getAttribute('data-box-id')!;
    return {
      onClick: (event: ReactMouseEvent<HTMLElement>) => latest.current.onClick(idOf(event)),
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        // A key of a control in the box is the control's
        if (event.target !== event.currentTarget) {
          return;
        }
        const id = idOf(event);
        const { boxes: all, wires, pane } = latest.current;
        if (isArrowKey(event.key)) {
          // With Ctrl, ⌘ or Alt, an arrow is the browser's Back or Forward
          if (withBrowserModifier(event)) {
            return;
          }
          const next = nextBox(id, event.key, all, wires);
          if (next !== undefined) {
            pane.current
              ?.querySelector<HTMLElement>(`[data-box-id="${next}"]`)
              ?.focus({ preventScroll: true });
          }
        } else if (event.key === 'Enter' || event.key === ' ') {
          latest.current.onClick(id);
        } else {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
      },
      // The box the focus reaches comes into view
      onFocus: (event: ReactFocusEvent<HTMLElement>) => {
        const id = idOf(event);
        setCurrent(id);
        const box = latest.current.byId.get(id);
        if (box) {
          bringIntoView(box.rect);
        }
      },
    };
  }, [latest, bringIntoView]);

  const boxProps = (id: string): BoxProps => ({
    role,
    tabIndex: id === tabStop ? 0 : -1,
    'data-box-id': id,
    ...handlers,
  });

  return { tabStop, boxProps };
}
