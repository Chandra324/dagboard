import { useState } from 'react';

/** Whether the brick page's code differs from where it started, and what the editor edits. */
export interface UnsavedCode {
  /** Whether the editor's code differs from the stored brick's */
  isCodeDirty: boolean;
  /**
   * Whether the editor has code a leave or a reload would lose: a saved brick's unsaved code, or a
   * new brick's code that differs from how it started
   */
  hasUnsavedCode: boolean;
  /** Sets how a new brick's code starts, from how it started until now */
  setStartCode: (code: (start: string | undefined) => string) => void;
  /**
   * What the editor's code is: the brick it started from, and a new brick's start, its template or
   * draft, which replaces the code too. The editor stays from one brick to another, and its undo
   * history starts again with each, so Undo never brings back another brick's code.
   */
  editorDocument: string;
}

// Monaco changes \r\n to \n, so code compares without them
const sameCode = (a: string | undefined, b: string | undefined) =>
  a?.replaceAll('\r\n', '\n') === b?.replaceAll('\r\n', '\n');

/**
 * The brick page's unsaved code, of `code` the editor has, `storedCode` the stored brick has, and
 * `editedOf` the brick the edits started from. A new brick's code as it started is its template,
 * or the code of the draft it came with. The page stays mounted from one brick to another, so how
 * it started is the brick's own.
 */
export function useUnsavedCode(
  functionId: string,
  storedCode: string | undefined,
  code: string | undefined,
  editedOf: string
): UnsavedCode {
  const isCodeDirty = !sameCode(storedCode, code);
  const [started, setStarted] = useState({ functionId, code: storedCode });
  const startCode =
    started.functionId === functionId ? started.code : storedCode;
  const setStartCode = (next: (start: string | undefined) => string) =>
    setStarted((was) => ({
      functionId,
      code: next(was.functionId === functionId ? was.code : storedCode),
    }));
  const hasUnsavedCode =
    functionId === '' ? !sameCode(startCode, code) : isCodeDirty;
  const editorDocument =
    functionId === '' ? `${editedOf}\n${startCode ?? ''}` : editedOf;
  return { isCodeDirty, hasUnsavedCode, setStartCode, editorDocument };
}
