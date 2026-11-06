import {
  GridStackEngine,
  type GridStackMoveOpts,
  type GridStackNode,
} from 'gridstack';

/**
 * Gridstack's engine, except that a dragged widget pushes any widget it overlaps out of its way.
 * Gridstack's own waits until the widget covers over half of the other one, so the drop
 * preview stayed put for several cells beside a bigger widget.
 */
export class PointerGridEngine extends GridStackEngine {
  protected override directionCollideCoverage(
    node: GridStackNode,
    o: GridStackMoveOpts,
    collides: GridStackNode[]
  ): GridStackNode | undefined {
    const collide =
      super.directionCollideCoverage(node, o, collides) ??
      collides.find((n) => !n.locked);
    o.collide = collide;
    return collide;
  }
}
