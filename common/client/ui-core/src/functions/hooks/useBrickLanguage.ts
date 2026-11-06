import { useMemo, useState } from 'react';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';

import type { SavePicker } from '../../core/layouts/main-layout/ShellSlots.tsx';
import { listingOrg } from '../../core/tenant/scope.ts';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import {
  brickLanguages,
  codeInLanguage,
  DEFAULT_LANGUAGE,
  languageOf,
  newBrickRuntime,
  type BrickLanguage,
} from '../brick-language.ts';
import { runtimeName } from '../utils/fn-utils.ts';
import type { EditedBrick } from './useEditedBrick.ts';
import useRuntimes from './useRuntimes.ts';
import type { UnsavedCode } from './useUnsavedCode.ts';

/** The brick's runtime and language, and the languages it may be written in. */
export interface BrickRuntime {
  /** The languages of the catalogue's runtimes */
  languages: BrickLanguage[];
  /** The runtime the brick runs and saves in, null until there's one */
  fnEnvironment: string | null;
  /** The runtime's language */
  fnLanguage: string | undefined;
  /**
   * Picks a new brick's language, where the edition doesn't pick the runtime itself: the code goes
   * to the new language's template while it's still the old one's
   */
  onLanguageChange: ((language: string) => void) | undefined;
}

/**
 * The runtime of the brick the page edits: its own, or else the first one there is to pick, the
 * edition's `runtimePicker`'s, or the first of the language picked, Python's until another is.
 */
export function useBrickLanguage({
  functionId,
  functionInfo,
  runtimePicker,
  setFunctionNode,
  setStartCode,
}: {
  functionId: string;
  functionInfo: FunctionInfoJson;
  runtimePicker: SavePicker | undefined;
  setFunctionNode: EditedBrick['setEdited'];
  setStartCode: UnsavedCode['setStartCode'];
}): BrickRuntime {
  const scope = useScope();
  const { data: runtimes = [] } = useRuntimes(listingOrg(scope), '*', '*');
  const languages = useMemo(() => brickLanguages(runtimes), [runtimes]);
  // A new brick's language, which its page picks where the catalogue has several
  const [newLanguage, setNewLanguage] = useState<string>();

  const fnRuntime = functionInfo.metadata?.runtimeEnvId;
  const fnEnvironment =
    runtimeName(fnRuntime) ??
    (runtimePicker
      ? runtimePicker.options[0]?.items?.[0]?.value
      : (newBrickRuntime(languages, newLanguage) ??
        runtimes.map(({ id }) => runtimeName(id)).find(Boolean))) ??
    null;
  const fnLanguage = languageOf(fnEnvironment, runtimes);
  const onLanguageChange =
    functionId === '' && !runtimePicker
      ? (language: string) => {
          setFunctionNode((old) => ({
            ...old!,
            code: codeInLanguage(
              old!.code ?? '',
              fnLanguage ?? DEFAULT_LANGUAGE,
              language
            ),
          }));
          setStartCode((start) =>
            codeInLanguage(start ?? '', fnLanguage ?? DEFAULT_LANGUAGE, language)
          );
          setNewLanguage(language);
        }
      : undefined;

  return { languages, fnEnvironment, fnLanguage, onLanguageChange };
}
