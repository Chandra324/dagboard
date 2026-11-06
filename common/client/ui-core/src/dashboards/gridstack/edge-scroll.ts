/** How near the scroller's top or bottom edge, in pixels, the pointer scrolls it */
export const EDGE_BAND = 60;

/** The most a frame scrolls, in pixels, with the pointer at the edge or beyond it */
export const MAX_STEP = 20;

/** The nearest ancestor of an element that scrolls up and down, if any */
export function scrollerOf(element: Element): HTMLElement | undefined {
  for (
    let parent = element.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    if (
      parent.scrollHeight > parent.clientHeight &&
      /auto|scroll/.test(getComputedStyle(parent).overflowY)
    ) {
      return parent;
    }
  }
  return undefined;
}

/**
 * While a widget drags or resizes in a grid: scrolls the grid's scroller each frame that the
 * pointer is near its visible top or bottom edge, faster nearer the edge, so the widget can go to
 * rows out of view. After each scroll it repeats the pointer's last move, so the drag or resize
 * follows the rows that scrolled under a pointer held still.
 *
 * Returns the function that stops it.
 */
export function startEdgeScroll(grid: Element): () => void {
  const scroller = scrollerOf(grid);
  if (!scroller) {
    return () => undefined;
  }
  let pointer: { clientX: number; clientY: number } | undefined;
  const track = (event: MouseEvent | TouchEvent) => {
    const point = 'touches' in event ? event.touches[0] : event;
    if (point) {
      pointer = { clientX: point.clientX, clientY: point.clientY };
    }
  };
  let frame = 0;
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const step = pointer ? stepFor(scroller, pointer.clientY) : 0;
    if (step === 0) {
      return;
    }
    const before = scroller.scrollTop;
    scroller.scrollTop = before + step;
    if (scroller.scrollTop !== before) {
      document.dispatchEvent(
        new MouseEvent('mousemove', { ...pointer, bubbles: true })
      );
    }
  };
  // On the window before the document, whose capture listeners for a resize stop the moves
  const options = { capture: true, passive: true };
  window.addEventListener('mousemove', track, options);
  window.addEventListener('touchmove', track, options);
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('mousemove', track, options);
    window.removeEventListener('touchmove', track, options);
  };
}

/** How far to scroll for a pointer at y: up (< 0) near the top, down near the bottom */
function stepFor(scroller: HTMLElement, y: number): number {
  const box = scroller.getBoundingClientRect();
  // the part of it on screen
  const top = Math.max(box.top, 0);
  const bottom = Math.min(box.bottom, window.innerHeight);
  const band = Math.min(EDGE_BAND, (bottom - top) / 4);
  if (band <= 0) {
    return 0;
  }
  const depth =
    y < top + band ? y - (top + band) : y > bottom - band ? y - (bottom - band) : 0;
  if (depth === 0) {
    return 0;
  }
  return (
    Math.sign(depth) * Math.min(MAX_STEP, Math.ceil((Math.abs(depth) / band) * MAX_STEP))
  );
}
