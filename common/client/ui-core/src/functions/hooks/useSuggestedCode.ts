import { t } from '@microquant/model/core/i18n/locale';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LINK_BRICK_PROMPT,
  withLinkBrickKind,
} from '@microquant/contracts/assistant';
import { useResizablePanelContext } from '@microquant/ui-kit/core/common/resizable-panels/store/ResizablePanelProvider.tsx';
import { notifyError } from '@microquant/ui-kit/core/utils/notification-utils.tsx';

import { useBackend } from '../../core/backend/BackendProvider.tsx';
import {
  assistantFailureMessage,
  isAiKeyRefused,
} from '../../core/backend/errors.ts';
import { useShellSlotsIfAny } from '../../core/layouts/main-layout/ShellSlots.tsx';
import type { NewBrickKind } from '../brick-draft.ts';
import { DEFAULT_LANGUAGE } from '../brick-language.ts';
import type { SuggestionPanelState } from '../components/suggestions-section/SuggestionsSection.tsx';
import { runtimeEnvironmentId } from '../utils/fn-utils.ts';
import type { EditedBrick } from './useEditedBrick.ts';

/** Opens the suggested code's panel, with what it shows, or closes it. */
export type ToggleSuggestedCode = (
  props:
    | { action: 'open'; panelState: SuggestionPanelState }
    | { action: 'close' }
) => void;

/**
 * The assistant's code for the brick page, from a prompt, in the panel beside the editor's code,
 * and whether it's being written. A Link Brick's, new or saved, is asked with LINK_BRICK_PROMPT's
 * start, which gives the assistant the Link Bricks instructions, and keeps its `brick_kind`, so it
 * saves as a Link Brick.
 */
export function useSuggestedCode({
  functionId,
  startKind,
  fnEnvironment,
  fnLanguage,
  isLinkBrick,
  setFunctionNode,
}: {
  functionId: string;
  startKind: NewBrickKind | undefined;
  fnEnvironment: string | null;
  fnLanguage: string | undefined;
  isLinkBrick: boolean;
  setFunctionNode: EditedBrick['setEdited'];
}) {
  const { assistant } = useBackend();
  const { assistantSetup } = useShellSlotsIfAny();
  const resizePanel = useResizablePanelContext((state) => state.resizePanel);
  const [panel, setPanel] = useState<SuggestionPanelState>(null);
  const [isFetching, setIsFetching] = useState(false);

  const toggle: ToggleSuggestedCode = useCallback(
    (props) => {
      if (props.action === 'open') {
        setPanel(props.panelState);

        setTimeout(() => {
          resizePanel('code-panel', 40);
          resizePanel('code-side-panel', 40);
          resizePanel('run-section-panel', 20);
        }, 0);
      } else {
        setPanel(null);

        setTimeout(() => {
          resizePanel('code-panel', 67);
          resizePanel('run-section-panel', 33);
        }, 0);
      }
    },
    [resizePanel]
  );

  // The page's visit of the brick it shows, which a new brick's draft starts again: the page stays
  // mounted from one brick to another, and the assistant's code, which takes seconds to come, goes
  // only to the visit it was asked in, else it's dropped. Compared by value, so StrictMode's
  // second run of the effect is the same visit.
  const visit = useRef({ functionId, startKind });
  useEffect(() => {
    const was = visit.current;
    if (was.functionId === functionId && was.startKind === startKind) return;
    visit.current = { functionId, startKind };
    setIsFetching(false);
    toggle({ action: 'close' });
  }, [functionId, startKind]);
  // Starts the visit again, so the code asked for until now is dropped
  const newVisit = () => {
    visit.current = { functionId, startKind };
  };

  // The assistant's code from the prompt: beside the editor's, to apply, or, with `write`, as for
  // a new brick's draft, written into the editor
  const suggest = useCallback(
    (prompt: string, write = false) => {
      // Nothing to ask for a blank prompt
      if (prompt.trim() === '') return;
      const runtimeEnvId = runtimeEnvironmentId(fnEnvironment!);
      const asked = visit.current;
      setIsFetching(true);
      toggle({
        action: 'open',
        panelState: { prompt },
      });

      const asking =
        isLinkBrick && !prompt.startsWith(LINK_BRICK_PROMPT)
          ? `${LINK_BRICK_PROMPT}${prompt}`
          : prompt;

      assistant
        .suggestCode(asking, runtimeEnvId)
        .then((f) => {
          if (asked !== visit.current) return;
          const code =
            isLinkBrick && f.code !== undefined
              ? withLinkBrickKind(f.code, fnLanguage ?? DEFAULT_LANGUAGE)
              : f.code;
          if (write) {
            setFunctionNode((old) => ({ ...old!, code }));
            toggle({ action: 'close' });
            return;
          }
          toggle({
            action: 'open',
            panelState: { prompt, response: code },
          });
        })
        .catch(async (errResponse) => {
          if (asked !== visit.current) return;
          // Why, as the backend says it for people, such as what the user must do first, or a
          // vendor's rate limit or outage; a refused AI key also opens the AI setup
          const message = await assistantFailureMessage(errResponse);
          if (message) {
            notifyError(t("Couldn't write the code"), message);
            if (await isAiKeyRefused(errResponse)) assistantSetup?.open?.();
          } else if (errResponse.status === 504) {
            notifyError(t('Timed out'), t('The AI took too long. Try again.'));
          } else {
            notifyError(t("Couldn't write the code"), t('Try again.'));
          }
        })
        .finally(() => {
          if (asked === visit.current) setIsFetching(false);
        });
    },
    [
      toggle,
      fnEnvironment,
      assistant,
      setFunctionNode,
      assistantSetup,
      isLinkBrick,
      fnLanguage,
    ]
  );

  // The suggested code, applied to the editor's, which closes its panel
  const apply = (code: string) => {
    setFunctionNode((old) => ({
      ...old!,
      code,
    }));
    toggle({ action: 'close' });
  };

  return { panel, isFetching, toggle, suggest, apply, newVisit };
}
