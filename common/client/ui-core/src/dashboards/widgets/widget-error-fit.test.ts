import { describe, expect, it } from 'vitest';

import { errorFit, type ErrorSizes } from './widget-error-fit.ts';

// A widget's error at Mantine's sizes: a 24 px icon, the links' 21.7 px line, the message's 21.7 px
// lines and the brick's 18.6 px one, 4 px apart
const ICON = 24;
const LINKS = 21.7;
const GAP = 4;
const sizes = (available: number, lines: number): ErrorSizes => ({
  available,
  fixed: ICON + GAP + GAP + LINKS,
  gap: GAP,
  lineHeight: 21.7,
  brickHeight: 18.6,
  lines,
});

describe('errorFit', () => {
  it('shows the whole message and the brick where the card has room', () => {
    expect(errorFit(sizes(200, 2))).toEqual({ lines: 2, brick: true });
  });

  it('drops the brick first, keeping the two-line message whole', () => {
    // 100 px leaves 46.3 for the message and the brick: two lines, and no room for the brick's
    expect(errorFit(sizes(100, 2))).toEqual({ lines: 2, brick: false });
  });

  it("then drops the message's extra lines, keeping one", () => {
    expect(errorFit(sizes(80, 2))).toEqual({ lines: 1, brick: false });
    expect(errorFit(sizes(80, 3))).toEqual({ lines: 1, brick: false });
  });

  it('keeps one line where nothing fits, for the card to clip', () => {
    expect(errorFit(sizes(20, 2))).toEqual({ lines: 1, brick: false });
  });

  it('shows three lines at most', () => {
    expect(errorFit(sizes(400, 6))).toEqual({ lines: 3, brick: true });
  });

  it('counts a line that fits but for rounding', () => {
    // 2 lines are 43.4 px, and the card leaves 43.1 for them
    expect(errorFit(sizes(96.8, 3))).toEqual({ lines: 2, brick: false });
  });

  it('shows a message without a brick in the lines that fit', () => {
    const fit = (available: number) =>
      errorFit({ ...sizes(available, 3), fixed: ICON + GAP, gap: 0, brickHeight: 0 })
        .lines;
    expect(fit(60)).toBe(1);
    expect(fit(100)).toBe(3);
  });
});
