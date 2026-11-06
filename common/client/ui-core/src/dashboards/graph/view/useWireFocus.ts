// The selection, the focus and the keys on our own graph view's wires, where a click on one does
// something. A click selects a wire where wires can be deleted, and Delete or Backspace delete it.
// Tab reaches the focused box's first wire after the box, the up and down keys move along the
// wires, left and right go to a wire's ends, Enter or Space click it, and Delete or Backspace
// delete it, and the focus goes on to the next wire.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { withBrowserModifier } from '@microquant/ui-kit/core/utils/browser-keys.ts';

import type { Rect } from './geometry.ts';
import { isArrowKey } from './navigation.ts';
import { useLatest } from './useLatest.ts';
import type { ViewWire } from './view-types.ts';
import { elementOf, focusAfterWire } from './wire-focus.ts';

interface WireFocusOptions {
  /** The whole view: Delete and Backspace are the view's while the focus is in it, or on the page */
  root: RefObject<HTMLDivElement | null>;
  /** The pane, which holds the boxes' and wires' elements */
  pane: RefObject<HTMLDivElement | null>;
  wires: ViewWire[];
  /** The box that Tab reaches, whose first wire Tab reaches next */
  boxTabStop: string | undefined;
  /** The selected wire's id, which the view keeps, as a click on a box or the pane clears it */
  selectedWire: string | undefined;
  selectWire: (id: string | undefined) => void;
  onWireClick?: (wire: ViewWire) => void;
  onWireDelete?: (wire: ViewWire) => void;
  bringIntoView: (rect: Rect) => void;
}

/** The rectangle of the flow between a wire's ends */
const wireRect = (wire: ViewWire): Rect => ({
  x: Math.min(wire.from.x, wire.to.x),
  y: Math.min(wire.from.y, wire.to.y),
  width: Math.abs(wire.to.x - wire.from.x),
  height: Math.abs(wire.to.y - wire.from.y),
});

/**
 * The wires' selection and focus: the selected wire, while it's there, whether the wires take the
 * focus, their tab stop, and one set of handlers for every wire.
 */
export function useWireFocus(options: WireFocusOptions) {
  const { root, pane, wires, boxTabStop, selectedWire, selectWire, bringIntoView } = options;
  const latest = useLatest(options);
  // The wire that Tab reaches, the last one focused
  const [currentWire, setCurrentWire] = useState<string>();
  // The wire being deleted that had the focus, and what moves the focus on once it's gone
  const refocus = useRef<{ wire: string; focus: () => void }>(undefined);

  // The wires take the focus where a click on one does something: the last one focused, else the
  // focused box's first, so Tab goes on from a box to its wires
  const focusable = options.onWireClick !== undefined || options.onWireDelete !== undefined;
  const tabStop = !focusable
    ? undefined
    : wires.some((wire) => wire.id === currentWire)
      ? currentWire
      : (
          wires.find((wire) => wire.source === boxTabStop) ??
          wires.find((wire) => wire.target === boxTabStop) ??
          wires[0]
        )?.id;
  const selected = wires.some((wire) => wire.id === selectedWire)
    ? selectedWire
    : undefined;

  // Delete or Backspace deletes the selected wire, unless the key edits text, or is a control's
  // outside the graph
  useEffect(() => {
    if (selected === undefined) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const focused = document.activeElement;
      const { wires: all, onWireDelete } = latest.current;
      const wire = all.find(({ id }) => id === selected);
      if (
        (event.key !== 'Delete' && event.key !== 'Backspace') ||
        !wire ||
        !onWireDelete ||
        (focused && focused !== document.body && !root.current?.contains(focused)) ||
        (focused as HTMLElement | null)?.isContentEditable ||
        focused?.matches('input, textarea, select')
      ) {
        return;
      }
      event.preventDefault();
      selectWire(undefined);
      // The focus on the wire, as a click leaves it, moves on once it's gone
      if (
        focused instanceof Element &&
        (focused.closest('[data-wire-id]') as SVGElement | null)?.dataset.wireId === wire.id
      ) {
        refocus.current = {
          wire: wire.id,
          focus: focusAfterWire(wire.id, wire.source, pane.current ?? document),
        };
      }
      onWireDelete(wire);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selected, latest, root, pane, selectWire]);

  // Once a deleted wire is gone, the focus that fell from it to the page goes to the wire after
  // it, else the one before, else its source box, so the keys keep their place
  useLayoutEffect(() => {
    const pending = refocus.current;
    if (!pending || wires.some(({ id }) => id === pending.wire)) {
      return;
    }
    refocus.current = undefined;
    const focused = document.activeElement;
    if (!focused || focused === document.body) {
      pending.focus();
    }
  }, [wires]);

  // A wire clicked, or Enter or Space on it, which selects it where wires can be deleted
  const onClick = useCallback(
    (wire: ViewWire) => {
      if (latest.current.onWireDelete) {
        selectWire(wire.id);
      }
      latest.current.onWireClick?.(wire);
    },
    [latest, selectWire]
  );

  const handlers = useMemo(() => {
    const focusOn = (attribute: 'boxId' | 'wireId', id: string) => {
      if (pane.current) {
        elementOf(pane.current, attribute, id)?.focus({ preventScroll: true });
      }
    };
    return {
      onKeyDown: (wire: ViewWire, event: ReactKeyboardEvent<SVGGElement>) => {
        const { wires: all, onWireDelete: remove } = latest.current;
        const at = all.findIndex(({ id }) => id === wire.id);
        // With Ctrl, ⌘ or Alt, an arrow is the browser's Back or Forward
        if (isArrowKey(event.key) && withBrowserModifier(event)) {
          return;
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          const next = all[at + (event.key === 'ArrowDown' ? 1 : -1)];
          if (next) {
            focusOn('wireId', next.id);
          }
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const end = event.key === 'ArrowLeft' ? wire.source : wire.target;
          focusOn('boxId', end);
        } else if (event.key === 'Enter' || event.key === ' ') {
          onClick(wire);
        } else if ((event.key === 'Delete' || event.key === 'Backspace') && remove) {
          selectWire(undefined);
          refocus.current = {
            wire: wire.id,
            focus: focusAfterWire(wire.id, wire.source, pane.current ?? document),
          };
          remove(wire);
        } else {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
      },
      // The wire the focus reaches comes into view
      onFocus: (wire: ViewWire) => {
        setCurrentWire(wire.id);
        bringIntoView(wireRect(wire));
      },
    };
  }, [latest, pane, selectWire, onClick, bringIntoView]);

  return { selected, focusable, tabStop, onClick, ...handlers };
}
