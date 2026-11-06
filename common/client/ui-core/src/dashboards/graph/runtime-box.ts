// The read-only graph's boxes, at fixed sizes: its layout places them by these sizes, so
// that none overlaps another, and the boxes draw at them.
import type { NodeType as DagboardNode } from '@microquant/model/dashboards/types/DashboardWrapper';

/**
 * How much of its kind's colour a compact box's background has, over the page's, in each scheme:
 * the label reads on it with AA contrast in both. The theme sets it in the variable.
 */
export const KIND_TINT = { light: '14%', dark: '22%' } as const;
export const KIND_TINT_VARIABLE = '--mq-graph-kind-tint';

/** A box's head in the full view: its kind's icon, its name and the line under it */
export const BOX_HEAD = 56;
/** A compact box, a chip of its name */
const CHIP_HEIGHT = 32;
/** A slot's row, in the full view */
export const SLOT_ROW = 22;
/** The space above and below the slots' rows */
export const SLOTS_PAD = 6;
/** How wide a compact box is, and one with its slots */
const WIDTH = { compact: 184, slots: 248 };
/** The space between the layout's columns, and between the boxes in a column */
export const COLUMN_GAP = 72;
export const ROW_GAP = 20;

export interface BoxSize {
  width: number;
  height: number;
}

/**
 * A box's size: a chip of its name when compact, and in the full view its head with a row for each
 * slot under it, as many as the side with more slots has
 */
export function runtimeBoxSize(
  node: Pick<DagboardNode, 'inputs' | 'outputs'>,
  compact: boolean
): BoxSize {
  if (compact) {
    return { width: WIDTH.compact, height: CHIP_HEIGHT };
  }
  const rows = Math.max(node.inputs.length, node.outputs.length);
  return {
    width: WIDTH.slots,
    height: BOX_HEAD + (rows > 0 ? 2 * SLOTS_PAD + rows * SLOT_ROW : 0),
  };
}

/** The middle of a slot's row, from the box's top, where its handle goes */
export function slotRowMiddle(index: number): number {
  return BOX_HEAD + SLOTS_PAD + index * SLOT_ROW + SLOT_ROW / 2;
}
