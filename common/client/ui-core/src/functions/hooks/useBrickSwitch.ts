import { useEffect, useRef, type RefObject } from 'react';

/**
 * The page stays mounted from one brick to another, and another brick starts with no run: once
 * the page edits another brick, `startAgain` stops the run going, and makes the outputs, the
 * console and the inputs the new brick's own. A save that moves the page to the brick it saved,
 * under its new name, as `savedTo` says, keeps them, as its run on save is of the code just saved.
 * The brick, `editedOf`, is the one the editor edits, which changes once it's read, in the same
 * render as its code and inputs. A run still going when the page closes is stopped too, by `stop`.
 */
export function useBrickSwitch({
  editedOf,
  savedTo,
  startAgain,
  stop,
}: {
  editedOf: string;
  savedTo: RefObject<string | null>;
  startAgain: () => void;
  stop: () => void;
}) {
  const runsOf = useRef(editedOf);
  useEffect(() => {
    if (runsOf.current === editedOf) return;
    runsOf.current = editedOf;
    const ownSave = savedTo.current === editedOf;
    savedTo.current = null;
    if (ownSave) return;
    startAgain();
  }, [editedOf]);
  useEffect(() => stop, []);
}
