import { useEffect, useRef, type RefObject } from 'react';

import { takeBrickDraft, useBrickDraft, type NewBrickKind } from '../brick-draft.ts';
import { brickTemplate, DEFAULT_LANGUAGE } from '../brick-language.ts';
import type { EditedBrick } from './useEditedBrick.ts';
import type { UnsavedCode } from './useUnsavedCode.ts';

/**
 * A new brick's start, once its runtime is known: the template of the kind its URL names, when
 * the page opens, the URL names another or a draft comes, and the draft's code and the
 * assistant's code from its prompt. A reload starts from the template again, and doesn't
 * ask the assistant again, since the draft is gone.
 */
export function useNewBrickStart({
  functionId,
  startKind,
  fnEnvironment,
  fnLanguage,
  setFunctionNode,
  setStartCode,
  codeRef,
  describe,
  suggest,
  newVisit,
}: {
  functionId: string;
  startKind: NewBrickKind | undefined;
  fnEnvironment: string | null;
  fnLanguage: string | undefined;
  setFunctionNode: EditedBrick['setEdited'];
  setStartCode: UnsavedCode['setStartCode'];
  /** The code to describe from now on */
  codeRef: RefObject<string>;
  /** Reads the inputs and outputs of the code */
  describe: (code: string) => void;
  /** Asks the assistant for code, and writes it into the editor */
  suggest: (prompt: string, write: boolean) => void;
  /** Drops the assistant's code asked for until now */
  newVisit: () => void;
}) {
  const pendingDraft = useBrickDraft((state) => state.draft);
  const startedKind = useRef<NewBrickKind | undefined>(undefined);
  useEffect(() => {
    if (functionId !== '' || fnEnvironment === null) {
      return;
    }
    const draft = pendingDraft === undefined ? undefined : takeBrickDraft();
    const fresh = draft !== undefined || startedKind.current !== startKind;
    // A draft starts the new brick again, so the code asked for the last one is dropped
    if (draft !== undefined) newVisit();
    startedKind.current = startKind;
    // A Logic Brick's too, as a new Link Brick's page goes to a new Logic Brick's
    const code =
      draft?.code ??
      (fresh
        ? brickTemplate(fnLanguage ?? DEFAULT_LANGUAGE, startKind ?? 'logic')
        : undefined);
    if (code !== undefined) {
      setFunctionNode((old) => ({ ...old!, code }));
      // The code to describe from now on, before the page renders it: an effect run again before
      // then, as React's StrictMode runs them twice, describes it, and not the code it replaces,
      // whose inputs would stay in the Inputs panel
      codeRef.current = code;
      setStartCode(() => code);
      // Described as it's set, since the editor checks only the code that changes once it's open,
      // which it may not be yet, so Run reads the outputs of the code it runs
      describe(code);
    }
    if (draft?.prompt !== undefined) {
      suggest(draft.prompt, true);
    }
  }, [functionId, pendingDraft, fnEnvironment, startKind]);
}
