// The pointer's gestures on our own graph view's boxes, for the editor: a drag on a box moves it,
// snapped to the background's lines, and a drag from a handle draws a wire to a handle of the
// other kind.
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';

import { snap, type Point, type Viewport } from './geometry.ts';
import { useLatest } from './useLatest.ts';
import type {
  BoxMeasure,
  ConnectionStart,
  DrawnWire,
  ViewBox,
  ViewConnection,
  ViewWire,
} from './view-types.ts';

/** How far the pointer moves a box, on the screen, before it drags */
const DRAG_THRESHOLD = 3;
/** How near a handle, on the screen, a wire being drawn ends at it */
const CONNECT_RADIUS = 20;
/** What a drag on a box doesn't start from: its controls, and its handles, which draw wires */
const NOT_DRAGGED =
  'button, a, input, select, textarea, [role="menuitem"], [data-handle-type]';

/** The box being dragged, and how far, snapped to the lines */
interface BoxDrag {
  id: string;
  dx: number;
  dy: number;
}

/** A handle of a box, which a wire being drawn ends at */
interface HandleEnd {
  box: string;
  slot: string;
}

interface BoxGesturesOptions {
  /** The pane, which a handle under the pointer must be in */
  pane: RefObject<HTMLDivElement | null>;
  boxes: ViewBox[];
  wires: ViewWire[];
  byId: ReadonlyMap<string, ViewBox>;
  /** The boxes' measures, whose handles a wire being drawn ends at */
  measured: RefObject<ReadonlyMap<string, BoxMeasure>>;
  getViewport: () => Viewport;
  subscribe: (listener: (viewport: Viewport) => void) => () => void;
  toFlow: (point: Point) => Point;
  /** Moves a box where a drag drops it: boxes drag where it's given */
  onBoxMove?: (id: string, position: Point) => void;
  /** Connects a wire drawn from handle to handle: handles draw wires where it's given */
  onConnect?: (connection: ViewConnection) => void;
  onConnectStart?: (start: ConnectionStart) => void;
  onConnectEnd?: () => void;
}

/**
 * The boxes' gestures. It gives the boxes and wires as they show, with the dragged box, and its
 * wires' ends, where the drag is, and the wire being drawn, and the handlers that start the
 * gestures on a box's element and keep the click that ends a drag from being a click.
 */
export function useBoxGestures(options: BoxGesturesOptions) {
  const { boxes, wires } = options;
  const latest = useLatest(options);
  const [drag, setDrag] = useState<BoxDrag>();
  const [connection, setConnection] = useState<DrawnWire>();
  // The pointer's gesture on a box, which stops as the view unmounts
  const gesture = useRef<() => void>(undefined);
  // Whether the click that ends a box's drag is the drag's, and not a click
  const dragClick = useRef(false);

  const [shownBoxes, shownWires] = useMemo(
    () => (drag === undefined ? [boxes, wires] : dragged(boxes, wires, drag)),
    [boxes, wires, drag]
  );

  useLayoutEffect(() => () => gesture.current?.(), []);

  // Follows the pointer with `move` until it's up, as `end` says, or cancelled, as `cancel` does
  const follow = (
    pointerId: number,
    move: (event: PointerEvent) => void,
    end: (event: PointerEvent) => void,
    cancel: () => void
  ) => {
    gesture.current?.();
    const ours = (event: PointerEvent) => event.pointerId === pointerId;
    const onMove = (event: PointerEvent) => ours(event) && move(event);
    const onUp = (event: PointerEvent) => {
      if (ours(event)) {
        stop();
        end(event);
      }
    };
    const onCancel = (event: PointerEvent) => {
      if (ours(event)) {
        stop();
        cancel();
      }
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      gesture.current = undefined;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    gesture.current = () => {
      stop();
      cancel();
    };
  };

  // A drag of a box, which shows it where it would drop, snapped to the lines, and moves it there.
  // The box follows the point of the flow the pointer grabbed, so it stays under the pointer as
  // the view moves too: as the press brings a box cut off by the pane's edge into view, or as the
  // wheel pans it, under a still pointer as well.
  const dragBox = (id: string, event: ReactPointerEvent<HTMLElement>) => {
    const { byId, toFlow, subscribe } = latest.current;
    const box = byId.get(id);
    if (!box) {
      return;
    }
    const start = { x: event.clientX, y: event.clientY };
    const grabbed = toFlow(start);
    let pointerAt = start;
    let to: Point | undefined;
    const place = () => {
      const at = toFlow(pointerAt);
      to = {
        x: snap(box.rect.x + at.x - grabbed.x),
        y: snap(box.rect.y + at.y - grabbed.y),
      };
      setDrag({ id, dx: to.x - box.rect.x, dy: to.y - box.rect.y });
    };
    const unsubscribe = subscribe(() => {
      if (to !== undefined) {
        place();
      }
    });
    follow(
      event.pointerId,
      (move) => {
        pointerAt = { x: move.clientX, y: move.clientY };
        if (
          to === undefined &&
          Math.hypot(pointerAt.x - start.x, pointerAt.y - start.y) < DRAG_THRESHOLD
        ) {
          return;
        }
        place();
      },
      () => {
        unsubscribe();
        if (to !== undefined) {
          // The click that ends the drag isn't one. It comes at once, with the pointer up, and
          // goes outside the view where the drag ended there, so a later click is the user's.
          dragClick.current = true;
          setTimeout(() => {
            dragClick.current = false;
          });
          latest.current.onBoxMove?.(id, to);
        }
        setDrag(undefined);
      },
      () => {
        unsubscribe();
        setDrag(undefined);
      }
    );
  };

  // The handle a wire being drawn ends at: the one under the pointer, else the nearest of the
  // kind it needs within reach
  const handleAt = (
    event: PointerEvent,
    type: ConnectionStart['type']
  ): HandleEnd | undefined => {
    const { pane, toFlow, getViewport, measured, byId } = latest.current;
    const under = (
      document.elementFromPoint?.(event.clientX, event.clientY) ??
      (event.target as Element | null)
    )?.closest?.<HTMLElement>('[data-handle-type]');
    const box = under?.closest<HTMLElement>('[data-box-place]')?.dataset.boxPlace;
    if (under && box !== undefined && pane.current?.contains(under)) {
      return under.dataset.handleType === type
        ? { box, slot: under.dataset.handleSlot ?? '' }
        : undefined;
    }
    return nearestHandle(
      toFlow({ x: event.clientX, y: event.clientY }),
      type,
      measured.current,
      byId,
      CONNECT_RADIUS / getViewport().zoom
    );
  };

  // A wire drawn from a handle, which follows the pointer, and connects where it ends at a handle
  // of the other kind
  const drawWire = (
    id: string,
    handle: HTMLElement,
    event: ReactPointerEvent<HTMLElement>
  ) => {
    const { toFlow } = latest.current;
    const type = handle.dataset.handleType === 'target' ? 'target' : 'source';
    const start: ConnectionStart = {
      box: id,
      slot: handle.dataset.handleSlot ?? '',
      type,
    };
    const rect = handle.getBoundingClientRect();
    const from = toFlow({
      x: type === 'source' ? rect.right : rect.left,
      y: (rect.top + rect.bottom) / 2,
    });
    setConnection({ start, from, to: from });
    latest.current.onConnectStart?.(start);
    const done = () => {
      setConnection(undefined);
      latest.current.onConnectEnd?.();
    };
    follow(
      event.pointerId,
      (move) => {
        const to = toFlow({ x: move.clientX, y: move.clientY });
        setConnection((drawn) => drawn && { ...drawn, to });
      },
      (up) => {
        const end = handleAt(up, type === 'source' ? 'target' : 'source');
        if (end) {
          latest.current.onConnect?.(
            type === 'source'
              ? { source: id, sourceHandle: start.slot, target: end.box, targetHandle: end.slot }
              : { source: end.box, sourceHandle: end.slot, target: id, targetHandle: start.slot }
          );
        }
        done();
      },
      done
    );
  };

  // A press on a box's place: on a handle, it draws a wire, and elsewhere, but on a control, it
  // drags the box, where the view lets them
  const onBoxPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey) {
      return;
    }
    dragClick.current = false;
    const id = event.currentTarget.dataset.boxPlace!;
    const target = event.target as Element;
    const handle = target.closest<HTMLElement>('[data-handle-type]');
    if (handle && latest.current.onConnect) {
      // No text selected as the wire draws
      event.preventDefault();
      drawWire(id, handle, event);
    } else if (latest.current.onBoxMove && !target.closest(NOT_DRAGGED)) {
      dragBox(id, event);
    }
  };

  // A click that ends a drag isn't one: it opens no details, and selects nothing
  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (dragClick.current) {
      dragClick.current = false;
      event.stopPropagation();
    }
  };

  return {
    shownBoxes,
    shownWires,
    /** The id of the box being dragged */
    dragging: drag?.id,
    /** The wire being drawn */
    connection,
    onBoxPointerDown,
    onClickCapture,
  };
}

/** The boxes and wires with the dragged box, and its wires' ends, moved where the drag is */
function dragged(
  boxes: ViewBox[],
  wires: ViewWire[],
  drag: BoxDrag
): [ViewBox[], ViewWire[]] {
  const shift = (point: Point) => ({ x: point.x + drag.dx, y: point.y + drag.dy });
  return [
    boxes.map((box) =>
      box.id === drag.id
        ? { ...box, rect: { ...box.rect, ...shift(box.rect) } }
        : box
    ),
    wires.map((wire) =>
      wire.source === drag.id || wire.target === drag.id
        ? {
            ...wire,
            from: wire.source === drag.id ? shift(wire.from) : wire.from,
            to: wire.target === drag.id ? shift(wire.to) : wire.to,
          }
        : wire
    ),
  ];
}

/** The handle of kind `type` nearest `point`, of the flow, within `radius` of it */
function nearestHandle(
  point: Point,
  type: ConnectionStart['type'],
  measured: ReadonlyMap<string, BoxMeasure>,
  byId: ReadonlyMap<string, ViewBox>,
  radius: number
): HandleEnd | undefined {
  let nearest: (HandleEnd & { distance: number }) | undefined;
  measured.forEach(({ handles }, id) => {
    const rect = byId.get(id)?.rect;
    handles.forEach((handle) => {
      const distance =
        rect && handle.type === type
          ? Math.hypot(rect.x + handle.x - point.x, rect.y + handle.y - point.y)
          : Infinity;
      if (distance <= radius && distance < (nearest?.distance ?? Infinity)) {
        nearest = { box: id, slot: handle.slot, distance };
      }
    });
  });
  return nearest;
}
