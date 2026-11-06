// How much of a widget's error fits in its card. WidgetError shows an icon, the message, in
// up to three lines, the "Logic Brick … failed" line and its links. In a card too short for them, flex
// would shrink the message's box below its lines, and cut one in half under the next. So the message
// keeps whole lines, and what goes first is the brick's line, then the message's extra lines: the
// icon and links stay.

/** The most lines a widget's error message shows, ending with an ellipsis where it has more. */
export const MAX_MESSAGE_LINES = 3;

/** The heights, in pixels, that decide what of a widget's error fits in its card. */
export type ErrorSizes = {
  /** The card's height inside its padding */
  available: number;
  /** The icon's and the links' heights, with the gaps around them, which always show */
  fixed: number;
  /** The gap between two lines of the error, such as the message and the brick's */
  gap: number;
  /** The height of one of the message's lines */
  lineHeight: number;
  /** The brick's line's height */
  brickHeight: number;
  /** The lines the message takes at the card's width, if it weren't clamped */
  lines: number;
};

/** What of a widget's error fits: the message's whole lines, at least one, and whether the brick's line does. */
export function errorFit({
  available,
  fixed,
  gap,
  lineHeight,
  brickHeight,
  lines,
}: ErrorSizes): { lines: number; brick: boolean } {
  const wanted = Math.max(1, Math.min(MAX_MESSAGE_LINES, lines));
  const room = available - fixed;
  if (room >= wanted * lineHeight + gap + brickHeight) {
    return { lines: wanted, brick: true };
  }
  // A small allowance for heights that round, as 21.7 px lines do
  const fits = Math.floor((room + 0.5) / lineHeight);
  return { lines: Math.max(1, Math.min(wanted, fits)), brick: false };
}

/** An element's line height in pixels, whatever form its style gives it in. */
export function lineHeightOf(element: Element): number {
  const style = getComputedStyle(element);
  const fontSize = parseFloat(style.fontSize) || 16;
  const lineHeight = parseFloat(style.lineHeight);
  if (Number.isNaN(lineHeight)) return fontSize * 1.2;
  return style.lineHeight.endsWith('px') ? lineHeight : lineHeight * fontSize;
}
