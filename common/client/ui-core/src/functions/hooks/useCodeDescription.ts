import { useCallback, useEffect, useRef, useState } from 'react';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import {
  isUnimplementedRejection,
  rejectionMessage,
} from '../../core/backend/errors.ts';
import { runtimeEnvironmentId } from '../utils/fn-utils.ts';
import type { EditedBrick } from './useEditedBrick.ts';

/**
 * The inputs and outputs of the code the brick page edits, as a save would read them, with nothing
 * saved: `describe` reads them for code that passed its syntax check, and shows them, and saved
 * code gets the saved brick's metadata back. A backend that can't describe code yet makes
 * `setCanRunUnsaved` false, so Run needs the brick saved.
 */
export function useCodeDescription({
  functionId,
  functionInfo,
  fnEnvironment,
  code,
  setFunctionNode,
  canRunUnsaved,
  setCanRunUnsaved,
}: {
  functionId: string;
  functionInfo: FunctionInfoJson;
  fnEnvironment: string | null;
  /** The editor's code */
  code: string | undefined;
  setFunctionNode: EditedBrick['setEdited'];
  canRunUnsaved: boolean;
  setCanRunUnsaved: (can: boolean) => void;
}) {
  const { functionCatalog } = useBackend();
  const [isDescribing, setIsDescribing] = useState(false);
  const [describeError, setDescribeError] = useState<string | null>(null);
  const latestDescribeRef = useRef('');
  // The code to describe once the page opens, which a new brick's start sets before it renders
  const codeRef = useRef(code ?? '');
  codeRef.current = code ?? '';

  const describe = useCallback(
    (code: string) => {
      if (!canRunUnsaved || fnEnvironment === null) return;
      const request = `${fnEnvironment}\n${code}`;
      if (latestDescribeRef.current === request) return;
      latestDescribeRef.current = request;
      if (
        functionId !== '' &&
        code.replaceAll('\r\n', '\n') ===
          functionInfo.code?.replaceAll('\r\n', '\n')
      ) {
        setDescribeError(null);
        setIsDescribing(false);
        setFunctionNode((old) => ({
          ...old!,
          metadata: functionInfo.metadata,
        }));
        return;
      }
      setIsDescribing(true);
      functionCatalog
        .describeCode({
          runtimeEnvId: runtimeEnvironmentId(fnEnvironment),
          code,
          functionId: functionId || undefined,
        })
        .then((metadata) => {
          if (latestDescribeRef.current !== request) return;
          setDescribeError(null);
          setFunctionNode((old) => ({ ...old!, metadata }));
        })
        .catch(async (rejection) => {
          if (await isUnimplementedRejection(rejection)) {
            setCanRunUnsaved(false);
          } else if (latestDescribeRef.current === request) {
            setDescribeError(await rejectionMessage(rejection));
          }
        })
        .finally(() => {
          if (latestDescribeRef.current === request) setIsDescribing(false);
        });
    },
    [
      canRunUnsaved,
      fnEnvironment,
      functionCatalog,
      functionId,
      functionInfo.code,
      functionInfo.metadata,
      setFunctionNode,
    ]
  );

  // A brick that was never saved shows its code's inputs from the start, in the runtime it gets
  useEffect(() => {
    if (functionId === '') describe(codeRef.current);
  }, [functionId, describe]);

  return { isDescribing, describeError, describe, codeRef };
}
