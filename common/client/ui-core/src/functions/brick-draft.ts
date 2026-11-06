// What the next new brick's editor starts with, when what opens it says, such as the
// single-user app's Make dialog: the code it starts from, such as a Link Brick's template, and a
// prompt, from which the assistant writes the code into the editor, as Suggest Code does. The
// editor takes the draft as it opens, so it's used once. The kind of brick it starts as is in the
// page's URL instead, where an edition's route takes it, so a reload or a link keeps it.
import { create } from 'zustand';

/** The kinds of brick a new brick's page can start as, other than a Logic Brick, named by its URL's `kind`. */
const NEW_BRICK_KINDS = ['link'] as const;

export type NewBrickKind = (typeof NEW_BRICK_KINDS)[number];

/** Whether `value` is a new brick's `kind`, as a route's search checks it. */
export const isNewBrickKind = (value: unknown): value is NewBrickKind =>
  (NEW_BRICK_KINDS as readonly unknown[]).includes(value);

interface BrickDraft {
  /** The code the editor starts from, else its own. */
  code?: string;
  /** What the assistant is asked for, whose code the editor takes once it's back. */
  prompt?: string;
}

export const useBrickDraft = create<{ draft: BrickDraft | undefined }>(
  () => ({ draft: undefined })
);

/** Gives the next new brick's editor this draft. */
export function setBrickDraft(draft: BrickDraft) {
  useBrickDraft.setState({ draft });
}

/** The draft, which the editor that takes it is the only one to use. */
export function takeBrickDraft(): BrickDraft | undefined {
  const { draft } = useBrickDraft.getState();
  useBrickDraft.setState({ draft: undefined });
  return draft;
}
