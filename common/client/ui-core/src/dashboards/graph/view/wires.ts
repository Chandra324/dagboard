// Our own graph view's wires: where each meets its boxes, and its path between
// them, as React Flow 11 draws them, so the wires look as React Flow's did.
import type { Edge } from '@microquant/model/dashboards/types/DashboardWrapper';

import type { Point, Rect } from './geometry.ts';

/** A handle's dot, whose middle is on its box's edge */
export const HANDLE_SIZE = 8;

/** Where a wire leaves a box: at the outer edge of its output's dot, `top` from the box's top */
export function sourceAnchor(box: Rect, top: number): Point {
  return { x: box.x + box.width + HANDLE_SIZE / 2, y: box.y + top };
}

/** Where a wire meets a box: at the outer edge of its input's dot, `top` from the box's top */
export function targetAnchor(box: Rect, top: number): Point {
  return { x: box.x - HANDLE_SIZE / 2, y: box.y + top };
}

// How far a control point is from its end: half the distance across, or, where the wire runs back,
// a curve that grows with it
function controlOffset(distance: number, curvature: number): number {
  return distance >= 0
    ? 0.5 * distance
    : curvature * 25 * Math.sqrt(-distance);
}

/**
 * A wire's path, a cubic Bézier from an output on one box's right to an input on another's left:
 * React Flow 11's getBezierPath, at its curvature
 */
export function wirePath(source: Point, target: Point, curvature = 0.25): string {
  const sourceControl = source.x + controlOffset(target.x - source.x, curvature);
  const targetControl = target.x - controlOffset(target.x - source.x, curvature);
  return (
    `M${source.x},${source.y} ` +
    `C${sourceControl},${source.y} ${targetControl},${target.y} ${target.x},${target.y}`
  );
}

/**
 * What a wire connects, which names it for screen readers: its source box's name and
 * output, to its target box's and input, such as "1 prices close → 2 chart y". A slot without a
 * name, such as a brick's only output, or a compact wire's, has its box's name alone.
 */
export function wireLabel(
  source: string,
  output: string | null | undefined,
  target: string,
  input: string | null | undefined
): string {
  const end = (box: string, slot: string | null | undefined) =>
    slot ? `${box} ${slot}` : box;
  return `${end(source, output)} → ${end(target, input)}`;
}

/**
 * A wire's id in the graph editor, from its edge's ends, which stays as other wires come and go,
 * and which the run details' Delete finds it by
 */
export const wireId = (edge: Edge) =>
  `${edge.sourceNodeId}:${edge.sourceVariableName}>${edge.targetNodeId}:${edge.targetVariableName}`;
