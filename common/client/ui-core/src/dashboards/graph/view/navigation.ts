// The keyboard's way around our own graph view: from a focused box, the arrow
// keys move to a connected box, right along its wires and left back up them, and up or down to the
// next box in its column.
import type { Rect } from './geometry.ts';

export interface NavBox {
  id: string;
  rect: Rect;
}

interface NavWire {
  source: string;
  target: string;
}

type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

export function isArrowKey(key: string): key is ArrowKey {
  return (
    key === 'ArrowLeft' ||
    key === 'ArrowRight' ||
    key === 'ArrowUp' ||
    key === 'ArrowDown'
  );
}

const middle = (rect: Rect) => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height / 2,
});

/**
 * The box that `key` moves the focus to from box `from`: right, the box a wire from it leads to,
 * and left, the box a wire into it comes from, the one nearest its level of each; up or down, the
 * nearest box above or below it in its column. Undefined where there's none.
 */
export function nextBox(
  from: string,
  key: ArrowKey,
  boxes: NavBox[],
  wires: NavWire[]
): string | undefined {
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const current = byId.get(from);
  if (!current) {
    return undefined;
  }
  const at = middle(current.rect);
  const nearest = (candidates: NavBox[], distance: (box: NavBox) => number) =>
    candidates
      .map((box) => ({ box, distance: distance(box) }))
      .sort((a, b) => a.distance - b.distance)[0]?.box.id;

  if (key === 'ArrowRight' || key === 'ArrowLeft') {
    const linked = wires
      .filter((wire) =>
        key === 'ArrowRight' ? wire.source === from : wire.target === from
      )
      .map((wire) => byId.get(key === 'ArrowRight' ? wire.target : wire.source))
      .filter((box): box is NavBox => box !== undefined && box.id !== from);
    return nearest(
      linked,
      (box) =>
        Math.abs(middle(box.rect).y - at.y) +
        Math.abs(middle(box.rect).x - at.x) / 1e6
    );
  }
  const down = key === 'ArrowDown';
  const column = boxes.filter((box) => {
    const { x, y } = middle(box.rect);
    return (
      box.id !== from &&
      x >= current.rect.x &&
      x <= current.rect.x + current.rect.width &&
      (down ? y > at.y : y < at.y)
    );
  });
  return nearest(column, (box) => Math.abs(middle(box.rect).y - at.y));
}
