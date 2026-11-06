// @vitest-environment jsdom
// The scroll of a grid's scroller while a widget drags or resizes near its edges, where jsdom
// has no layout or scroll: the scroller's box and its scroll are stubbed, and the frames are
// fake timers
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  EDGE_BAND,
  MAX_STEP,
  scrollerOf,
  startEdgeScroll,
} from './edge-scroll.ts';

// A scroller 600 px high at the window's top 100 px, which scrolls 1000 px, with a grid in it
function scrolling(): { scroller: HTMLElement; grid: HTMLElement } {
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  const grid = document.createElement('div');
  scroller.append(grid);
  document.body.append(scroller);
  let scrollTop = 0;
  Object.defineProperties(scroller, {
    clientHeight: { value: 600 },
    scrollHeight: { value: 1600 },
    scrollTop: {
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = Math.max(0, Math.min(1000, value));
      },
    },
  });
  vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 100, 800, 600)
  );
  return { scroller, grid };
}

// A move of the pointer, which reaches the page's elements
const pointAt = (clientY: number) =>
  document.body.dispatchEvent(
    new MouseEvent('mousemove', { clientX: 300, clientY, bubbles: true })
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.stubGlobal('innerHeight', 900);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('scrollerOf', () => {
  test("is the grid's nearest ancestor that scrolls up and down", () => {
    const { scroller, grid } = scrolling();
    expect(scrollerOf(grid)).toBe(scroller);
  });

  test('is none when no ancestor scrolls', () => {
    const grid = document.createElement('div');
    document.body.append(grid);
    expect(scrollerOf(grid)).toBeUndefined();
  });
});

describe('startEdgeScroll', () => {
  test('scrolls down each frame the pointer is near the bottom edge, faster nearer it, until the end', () => {
    const { scroller, grid } = scrolling();
    const stop = startEdgeScroll(grid);
    pointAt(700 - EDGE_BAND / 2);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(MAX_STEP / 2);
    pointAt(700 - 1);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(MAX_STEP / 2 + MAX_STEP);
    // past the edge, at the fastest
    pointAt(850);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(MAX_STEP / 2 + 2 * MAX_STEP);
    for (let i = 0; i < 100; i++) {
      vi.advanceTimersToNextFrame();
    }
    expect(scroller.scrollTop).toBe(1000);
    stop();
  });

  test("follows the pointer's moves that the document's own listeners stop, as a resize's do", () => {
    const { scroller, grid } = scrolling();
    const stop = (event: Event) => event.stopPropagation();
    document.addEventListener('mousemove', stop, true);
    const end = startEdgeScroll(grid);
    pointAt(690);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBeGreaterThan(0);
    end();
    document.removeEventListener('mousemove', stop, true);
  });

  test('scrolls up near the top edge, and not between the edges', () => {
    const { scroller, grid } = scrolling();
    scroller.scrollTop = 500;
    const stop = startEdgeScroll(grid);
    pointAt(400);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(500);
    pointAt(100);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(500 - MAX_STEP);
    stop();
  });

  test('measures the edges on the part of the scroller on screen', () => {
    const { scroller, grid } = scrolling();
    // its bottom 100 px below the window's
    vi.stubGlobal('innerHeight', 600);
    const stop = startEdgeScroll(grid);
    pointAt(599);
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(MAX_STEP);
    stop();
  });

  test("repeats the pointer's last move after each scroll, so the drag follows the rows under it", () => {
    const { grid } = scrolling();
    const moves: [number, number, boolean][] = [];
    // the moves sent to the document itself, as gridstack listens for them
    document.addEventListener('mousemove', (event) => {
      if (event.target === document) {
        moves.push([event.clientX, event.clientY, event.isTrusted]);
      }
    });
    const stop = startEdgeScroll(grid);
    pointAt(690);
    vi.advanceTimersToNextFrame();
    expect(moves).toEqual([[300, 690, false]]);
    // and none while it doesn't scroll
    pointAt(400);
    vi.advanceTimersToNextFrame();
    expect(moves).toHaveLength(1);
    stop();
  });

  test('scrolls no more once stopped', () => {
    const { scroller, grid } = scrolling();
    const stop = startEdgeScroll(grid);
    pointAt(690);
    vi.advanceTimersToNextFrame();
    const at = scroller.scrollTop;
    stop();
    vi.advanceTimersToNextFrame();
    expect(scroller.scrollTop).toBe(at);
  });

  test('does nothing for a grid with no scroller', () => {
    const grid = document.createElement('div');
    document.body.append(grid);
    const stop = startEdgeScroll(grid);
    pointAt(890);
    vi.advanceTimersToNextFrame();
    stop();
  });
});
