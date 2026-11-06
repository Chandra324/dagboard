import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { isEqual } from 'lodash-es';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';

// Monaco changes \r\n to \n, so code compares without them
const sameCode = (a: string | undefined, b: string | undefined) =>
  a?.replaceAll('\r\n', '\n') === b?.replaceAll('\r\n', '\n');

export interface EditedBrick {
  /** The brick as the page edits it. */
  edited: FunctionInfoJson;
  setEdited: Dispatch<SetStateAction<FunctionInfoJson>>;
  /** The stored brick, when it changed under unsaved edits, which the page keeps until the user chooses. */
  changed: FunctionInfoJson | undefined;
  /** Replaces the edits with the stored brick. */
  loadChanged: () => void;
  /** Keeps the edits, which a save writes over the stored brick. */
  keepEdits: () => void;
  /**
   * The id of the brick whose stored version the edits last started from: it changes, in the same
   * render as `edited`, once the page starts on another brick, so the code's editor starts its
   * undo history again there, and Undo never brings back another brick's code.
   */
  editedOf: string;
}

/**
 * The brick a page edits, which follows the stored one as it changes, as a folder's sync brings
 * it in, while it has no unsaved edits. Under unsaved edits, the page keeps them, and
 * `changed` has the stored brick, until the user loads it or keeps the edits. Another brick's id
 * starts again from the stored one.
 */
export function useEditedBrick(
  functionId: string,
  stored: FunctionInfoJson
): EditedBrick {
  const [edited, setEdited] = useState(stored);
  const [changed, setChanged] = useState<FunctionInfoJson>();
  const [editedOf, setEditedOf] = useState(functionId);
  // The stored brick the edits started from, or last followed
  const base = useRef({ functionId, stored });
  const current = useRef(edited);
  current.current = edited;

  useEffect(() => {
    const was = base.current;
    base.current = { functionId, stored };
    // Another brick, once it's read, is where the edits start again
    if (stored !== undefined) setEditedOf(functionId);
    if (isEqual(stored, current.current)) {
      setChanged(undefined);
      return;
    }
    const unsaved =
      was.functionId === functionId &&
      was.stored !== undefined &&
      stored !== undefined &&
      !sameCode(current.current?.code, was.stored.code) &&
      !sameCode(current.current?.code, stored.code);
    if (unsaved) {
      setChanged(stored);
    } else {
      setEdited(stored);
      setChanged(undefined);
    }
  }, [functionId, stored]);

  return {
    edited,
    setEdited,
    changed,
    loadChanged: () => {
      if (changed !== undefined) setEdited(changed);
      setChanged(undefined);
    },
    keepEdits: () => setChanged(undefined),
    editedOf,
  };
}
