// The cards fixed at the screen's bottom right, beside the page, such as the workspace export's
// progress or the folder's access card. Mantine's notifications show at the same corner, above
// them in z-order, and would cover them and their buttons: so each card gives its element to
// `cornerCard`, as its ref, and the tallest one's height, with a gap, goes into a CSS variable on
// the document, which lifts the notifications' bottom containers above the cards.

/** The CSS variable with the height the notifications at the bottom keep clear: 0px with no card. */
export const CORNER_CARDS_HEIGHT = '--mq-corner-cards-height';

/** The space between the tallest card and the notifications above it, in px. */
const GAP = 12;

/** The height of each card shown, in px. */
const heights = new Map<HTMLElement, number>();

function showHeight() {
  const tallest = Math.max(0, ...heights.values());
  document.documentElement.style.setProperty(
    CORNER_CARDS_HEIGHT,
    tallest > 0 ? `${tallest + GAP}px` : '0px'
  );
}

/**
 * The ref of a card at the bottom right, which keeps the notifications above it while it shows,
 * as its size changes, and until it unmounts.
 */
export function cornerCard(
  element: HTMLElement | null
): (() => void) | undefined {
  if (!element) return undefined;
  const measure = () => {
    heights.set(element, element.getBoundingClientRect().height);
    showHeight();
  };
  measure();
  const observer =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(measure);
  observer?.observe(element);
  return () => {
    observer?.disconnect();
    heights.delete(element);
    showHeight();
  };
}
