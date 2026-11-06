// The first-use tips' sets by their ids, apart from their tips, so that what reads only
// whether any set is still to show, such as Learn more's tips item, doesn't load the tips'
// text with the app.

/**
 * The sets, in the order they show when several triggers hold at once: the dialogs' first, which
 * show over the page's.
 */
export const TIP_SETS = [
  'brick-picker',
  'logic-brick-editor',
  'viz-brick-editor',
  'input-brick-editor',
  'dagboard-view',
  'dagboard-edit',
  'dagboard-graph',
  'brick-editor',
] as const;

/**
 * A set of tips: `dagboard-view` on the first dagboard the user opens, `dagboard-edit` the first
 * time in edit mode, `dagboard-graph` the first time in Graph, and `brick-editor` on the first
 * brick opened. The dialogs' sets show the first time each dialog opens: the brick picker, and a
 * node's editor, a Logic Brick's, a Viz Brick's or an Input Brick's.
 */
export type TipSetId = (typeof TIP_SETS)[number];

/** The dialogs' sets, which a page's set that shows as the dialog opens gives way to. */
export const DIALOG_TIP_SETS: readonly TipSetId[] = [
  'brick-picker',
  'logic-brick-editor',
  'viz-brick-editor',
  'input-brick-editor',
];
