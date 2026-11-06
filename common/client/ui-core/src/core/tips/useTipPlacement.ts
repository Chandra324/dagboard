// Where a first-use tip, or a callout like it, shows beside its anchor, followed as
// the page scrolls and lays out, and beside the dialog its anchor is in, such as the brick picker,
// where there's room.
import { useLayoutEffect, useState, type RefObject } from 'react';

import { DIALOG, findAnchor } from './anchors.ts';
import {
  drawerBoxes,
  placeBeside,
  placeTip,
  resultBoxes,
  type Box,
  type Placement,
} from './placement.ts';

// The popover's height before it's measured, as with a two-line text
const HEIGHT = 160;
/**
 * How often the tips look for a set's anchors, which the page renders after the trigger holds, and
 * follow the shown tip's anchor as the page lays out
 */
export const POLL_MS = 250;
/** Below the modals and the menus, which Mantine puts at 200 and 300, so that they cover the tips */
export const TIP_Z_INDEX = 199;
/**
 * The CSS variable, on the page's root, that holds the height of a phone's tip sheet while it
 * shows, at the screen's bottom, so what floats at the bottom, as edit mode's +, stays above it
 */
export const TIP_SHEET_HEIGHT = '--tip-sheet-height';
/**
 * A phone's tip sheet: at the modals' 200, over the page's controls, which go up to 200 too, as it's
 * drawn after them, and under a drawer's sheet, at 201, and a dialog opened after it
 */
export const SHEET_Z_INDEX = 200;
/** Over a dialog, which Mantine puts at 200, and under its dropdowns, at 300, which cover the tip */
export const OVER_DIALOG_Z_INDEX = 250;
/** The fields and buttons of a dialog that's open, which a tip over it covers as little of as it can */
export const DIALOG_CONTROLS = [
  'input',
  'button',
  'textarea',
  '[role="switch"]',
]
  .map((control) => `${DIALOG} ${control}`)
  .join(', ');

const NONE = (): Box[] => [];

/**
 * Where the popover goes beside its anchor's `rect`, at its measured size, followed as the page and
 * its results lay out (`placeTip`): undefined before it's placed, and while there's no rect. It
 * covers what `avoided` gives as little as it can too, as the results and the drawers.
 */
export function usePlacement(
  rect: DOMRect | null | undefined,
  popover: RefObject<HTMLDivElement | null>,
  avoided: () => Box[] = NONE
): Placement | undefined {
  const [placement, setPlacement] = useState<Placement>();
  useLayoutEffect(() => {
    if (!rect) return undefined;
    const place = () => {
      const next = placeTip(
        rect,
        popover.current?.offsetHeight || HEIGHT,
        [...resultBoxes(), ...drawerBoxes(rect), ...avoided()],
        { width: window.innerWidth, height: window.innerHeight }
      );
      setPlacement((previous) =>
        previous?.top === next.top &&
        previous.left === next.left &&
        previous.width === next.width
          ? previous
          : next
      );
    };
    place();
    const timer = setInterval(place, POLL_MS);
    window.addEventListener('resize', place);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', place);
    };
  }, [rect, popover, avoided]);
  return placement;
}

/**
 * Where the anchor is on screen, followed as the page scrolls and lays out: null once it's gone,
 * and undefined before it's measured. With `onTop`, it's gone once it isn't in the dialog on top,
 * as when another dialog opens over its own.
 */
export function useAnchorRect(
  anchor: string,
  onTop = false
): DOMRect | null | undefined {
  const [rect, setRect] = useState<DOMRect | null>();
  useLayoutEffect(() => {
    const measure = () => {
      const measured =
        findAnchor(anchor, onTop)?.getBoundingClientRect() ?? null;
      setRect((previous) =>
        sameRect(previous, measured) ? previous : measured
      );
    };
    measure();
    const timer = setInterval(measure, POLL_MS);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [anchor, onTop]);
  return rect;
}

const sameRect = (a: DOMRect | null | undefined, b: DOMRect | null): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);

interface InDialog {
  /** Whether its anchor is in a dialog, which it goes over */
  inDialog: boolean;
  /** Where it goes beside that dialog, if there's room */
  beside?: Placement;
}

const NOT_IN_DIALOG: InDialog = { inDialog: false };

/**
 * Whether the popover's anchor, at `rect`, is in a dialog, and where it goes beside the dialog, so
 * that it covers none of its fields, followed as the page lays out, as `usePlacement` does
 */
export function useBesideDialog(
  anchor: string | undefined,
  rect: DOMRect | null | undefined,
  popover: RefObject<HTMLDivElement | null>
): InDialog {
  const [where, setWhere] = useState<InDialog>(NOT_IN_DIALOG);
  useLayoutEffect(() => {
    if (anchor === undefined || !rect) {
      setWhere(NOT_IN_DIALOG);
      return undefined;
    }
    const place = () => {
      const dialog = findAnchor(anchor)?.closest(DIALOG);
      const next: InDialog = dialog
        ? {
            inDialog: true,
            beside: placeBeside(
              rect,
              dialog.getBoundingClientRect(),
              popover.current?.offsetHeight || 0,
              { width: window.innerWidth, height: window.innerHeight }
            ),
          }
        : NOT_IN_DIALOG;
      setWhere((previous) =>
        previous.inDialog === next.inDialog &&
        previous.beside?.top === next.beside?.top &&
        previous.beside?.left === next.beside?.left &&
        previous.beside?.width === next.beside?.width
          ? previous
          : next
      );
    };
    place();
    const timer = setInterval(place, POLL_MS);
    window.addEventListener('resize', place);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', place);
    };
  }, [anchor, rect, popover]);
  return where;
}
