import { t } from '@microquant/model/core/i18n/locale';
import { useRef, useState } from 'react';
import { Flex, Stack } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import type { FunctionInfoJson } from '@microquant/contracts/shared/faasd';
import Panel from '@microquant/ui-kit/core/common/resizable-panels/Panel.tsx';
import PanelGroup from '@microquant/ui-kit/core/common/resizable-panels/PanelGroup.tsx';
import PanelResizeHandle from '@microquant/ui-kit/core/common/resizable-panels/PanelResizeHandle.tsx';
import { ResizablePanelProvider } from '@microquant/ui-kit/core/common/resizable-panels/store/ResizablePanelProvider.tsx';
import { useSearch } from '@tanstack/react-router';

import {
  useAssistantNeedsSetup,
  useHasAssistant,
} from '../core/ai-assistant/hooks/useAskAssistant.ts';
import useAppRouter from '../core/hooks/useAppRouter.tsx';
import { NARROW } from '../core/layouts/main-layout/drawers/drawer-store.ts';
import {
  useShellSlotsIfAny,
  type SavePicker,
} from '../core/layouts/main-layout/ShellSlots.tsx';
import {
  ShareTabDialog,
  useHasShareTab,
} from '../dashboards/toolbar/ShareTabDialog.tsx';
import { isNewBrickKind, type NewBrickKind } from './brick-draft.ts';
import { WithBrickBanner } from './components/BrickBanner.tsx';
import { BrickBar } from './components/BrickBar.tsx';
import { useConsoleLogs } from './components/BrickConsole.tsx';
import { CodePanel } from './components/CodePanel.tsx';
import { ConsolePanel } from './components/ConsolePanel.tsx';
import type { MonacoEditorRef } from './components/editor/MonacoEditor.tsx';
import { RunSection } from './components/RunSection.tsx';
import { between } from './components/stacked-panels.ts';
import { SuggestedCodePanel } from './components/SuggestedCodePanel.tsx';
import { useBrickBarActions } from './hooks/useBrickBarActions.ts';
import { useBrickDelete } from './hooks/useBrickDelete.ts';
import { useBrickHotkeys } from './hooks/useBrickHotkeys.ts';
import {
  useBrickInputs,
  useFixtureInputs,
  useKeptInputValues,
} from './hooks/useBrickInputs.ts';
import { useBrickLanguage } from './hooks/useBrickLanguage.ts';
import { useBrickRun } from './hooks/useBrickRun.ts';
import { useBrickSave } from './hooks/useBrickSave.tsx';
import { useBrickSwitch } from './hooks/useBrickSwitch.ts';
import { useCodeDescription } from './hooks/useCodeDescription.ts';
import { useEditedBrick } from './hooks/useEditedBrick.ts';
import useFunctionInfo from './hooks/useFunctionInfo.ts';
import { useNewBrickStart } from './hooks/useNewBrickStart.ts';
import { useOpenedBrick } from './hooks/useOpenedBrick.ts';
import { useSuggestedCode } from './hooks/useSuggestedCode.ts';
import { useUnsavedCode } from './hooks/useUnsavedCode.ts';
import {
  getButtonDisabledStates,
  shortcutRuns,
} from './utils/disabled-buttons-util.ts';

/** No runtime to pick: a brick keeps its runtime, or gets the first one the catalogue lists. */
const useNoRuntimePicker = (): SavePicker | undefined => undefined;

/** The search of a new brick's page that names another page at its path: its kind. */
const NEW_BRICK_SEARCH = ['kind'];

/**
 * A function's page. The edition's route gives it the function's id, empty for a new function. On a
 * page whose navbar takes the header's place, its top bar has its name.
 */
export default function FunctionsPage({ functionId }: { functionId: string }) {
  // global state
  const { loadData, kind } = useSearch({ strict: false });
  const { data: functionInfo } = useFunctionInfo(functionId);

  return (
    <Flex direction="column" h="100%">
      <BrickBar functionId={functionId} metadata={functionInfo?.metadata} />
      <Stack flex="1 1 0" mih={0} p="md">
        <ResizablePanelProvider>
          <FunctionsPageContent
            functionId={functionId}
            functionInfo={functionInfo!}
            loadDataHash={loadData}
            startKind={isNewBrickKind(kind) ? kind : undefined}
          />
        </ResizablePanelProvider>
      </Stack>
    </Flex>
  );
}

/**
 * The brick page's panels: the code, the suggested code while it's open, the run section, and the
 * console under them. Its effects run in the order of its hooks, so a brick's start, its inputs
 * and its runs follow one another as they're listed.
 */
function FunctionsPageContent({
  functionId,
  functionInfo,
  loadDataHash,
  startKind,
}: {
  functionId: string;
  functionInfo: FunctionInfoJson;
  loadDataHash: string | undefined;
  /** The kind of brick a new brick's URL starts it as, else a Logic Brick. */
  startKind: NewBrickKind | undefined;
}) {
  const { fnInfo, readOnlySource, pinned, readOnly, isLinkBrick } =
    useOpenedBrick(functionId, functionInfo, startKind);

  const { savePickers: { useRuntime = useNoRuntimePicker } = {} } =
    useShellSlotsIfAny();
  const hasAssistant = useHasAssistant();
  // Until the assistant is set up, Suggest Code's panel leads to its setup in place of the prompt
  const assistantNeedsSetup = useAssistantNeedsSetup();
  const suggestCodeLabel = assistantNeedsSetup
    ? t('Set up AI to suggest code')
    : t('Suggest Code');
  const hasShareTab = useHasShareTab();
  const runtimePicker = useRuntime();

  // The brick as the page edits it, which follows the stored one, as a folder's sync brings it in,
  // unless the page has unsaved edits, which it keeps until the user chooses
  const {
    edited: functionNode,
    setEdited: setFunctionNode,
    changed: changedElsewhere,
    loadChanged,
    keepEdits,
    editedOf,
  } = useEditedBrick(functionId, functionInfo);
  const [isWaitingToValidate, setIsWaitingToValidate] = useState(false);
  const [codeHasError, setCodeHasError] = useState(false);
  // A saved brick's Share, where the edition has a share tab: the tab, for the brick's space
  const [sharing, setSharing] = useState(false);
  const onShare =
    hasShareTab && functionId !== '' ? () => setSharing(true) : undefined;
  const monacoEditorRef = useRef<MonacoEditorRef>(null);
  const { logs: consoleLogs, log, clear: clearConsole } = useConsoleLogs();

  const { isCodeDirty, hasUnsavedCode, setStartCode, editorDocument } =
    useUnsavedCode(functionId, functionInfo?.code, functionNode?.code, editedOf);
  // A new brick's other kind is another page, as its template replaces the code
  const { push: navigateTo } = useAppRouter(hasUnsavedCode, NEW_BRICK_SEARCH);
  const {
    signature,
    namedValues,
    setNamedValues,
    inputErrors,
    setInputErrors,
    validateField,
    onValidationChange,
    hasInputErrors,
  } = useBrickInputs(functionNode?.metadata);
  const { languages, fnEnvironment, fnLanguage, onLanguageChange } =
    useBrickLanguage({
      functionId,
      functionInfo,
      runtimePicker,
      setFunctionNode,
      setStartCode,
    });

  const runs = useBrickRun({
    functionId,
    code: functionNode.code,
    outputs: functionNode.metadata?.outputs,
    isCodeDirty,
    fnEnvironment,
    log,
  });
  const description = useCodeDescription({
    functionId,
    functionInfo,
    fnEnvironment,
    code: functionNode.code,
    setFunctionNode,
    canRunUnsaved: runs.canRunUnsaved,
    setCanRunUnsaved: runs.setCanRunUnsaved,
  });
  const suggestions = useSuggestedCode({
    functionId,
    startKind,
    fnEnvironment,
    fnLanguage,
    isLinkBrick,
    setFunctionNode,
  });
  useNewBrickStart({
    functionId,
    startKind,
    fnEnvironment,
    fnLanguage,
    setFunctionNode,
    setStartCode,
    codeRef: description.codeRef,
    describe: description.describe,
    suggest: suggestions.suggest,
    newVisit: suggestions.newVisit,
  });

  const {
    suggestCode,
    save,
    run,
    delete: deleteBtnState,
  } = getButtonDisabledStates({
    codeHasError,
    isComputing: runs.isComputing,
    isFetching: suggestions.isFetching,
    isWaitingToValidate,
    fnInfo,
    isCodeDirty,
    hasInputErrors,
    canRunUnsaved: runs.canRunUnsaved,
    isDescribing: description.isDescribing,
    describeError: description.describeError,
    readOnly,
  });

  const saves = useBrickSave({
    functionId,
    functionInfo,
    fnInfo,
    fnEnvironment,
    runtimePicker,
    code: functionNode.code,
    setFunctionNode,
    setPreviewCode: runs.setPreviewCode,
    log,
    navigateTo,
    lastRunRef: runs.lastRunRef,
    namedValues,
    runDisabled: run.isDisabled,
    run: runs.run,
  });
  const { remove, isDeleting } = useBrickDelete(functionId, navigateTo);

  // On a phone the code, the suggested code and the run section stack, each the screen's width,
  // rather than share it side by side
  const stacked =
    useMediaQuery(NARROW, false, { getInitialValueInEffect: false }) ?? false;
  useBrickBarActions({
    name: functionId,
    run,
    isComputing: runs.isComputing,
    onRun: () => runs.run(namedValues),
    onStop: runs.abort,
    // A read-only or pinned brick's code never changes in place, so its page saves nothing
    ...(!readOnly && { save }),
    isSaving: saves.isSaving,
    onSave: saves.openSaveModal,
    remove: deleteBtnState,
    isDeleting,
    onDelete: remove,
    onShare,
  });

  useBrickSwitch({
    editedOf,
    savedTo: saves.savedTo,
    startAgain: () => {
      runs.reset();
      clearConsole();
      setNamedValues(signature?.inputs);
      setInputErrors({});
    },
    stop: runs.stopRuns,
  });
  useKeptInputValues(signature?.inputs, setNamedValues);
  useBrickHotkeys(
    {
      save: () => {
        if (save.isDisabled) return;
        saves.saveWithKey();
      },
      run: () => {
        if (!shortcutRuns({ runDisabled: run.isDisabled, isComputing: runs.isComputing }))
          return;
        runs.run(namedValues);
      },
    },
    (key) => isWaitingToValidate || (key === 'run' && description.isDescribing)
  );
  useFixtureInputs(functionId, loadDataHash, signature?.inputs, setNamedValues);

  return (
    <>
      <WithBrickBanner
        functionId={functionId}
        fnInfo={fnInfo}
        code={functionNode?.code ?? ''}
        pinned={pinned}
        readOnlySource={readOnlySource}
        changedElsewhere={changedElsewhere !== undefined}
        onLoadChanged={loadChanged}
        onKeepEdits={keepEdits}
      >
        <PanelGroup direction="vertical" groupId="function-page-root-panel">
          <Panel order={1} panelId="top-level-panel" defaultSize={75}>
            <PanelGroup
              direction={stacked ? 'vertical' : 'horizontal'}
              groupId="function-page-top-level-panel"
            >
              <CodePanel
                stacked={stacked}
                languages={languages}
                language={fnLanguage}
                onLanguageChange={onLanguageChange}
                suggestCode={
                  hasAssistant
                    ? {
                        label: suggestCodeLabel,
                        disabled: suggestCode.isDisabled,
                        onOpen: () => {
                          suggestions.toggle({ action: 'open', panelState: {} });
                        },
                      }
                    : undefined
                }
                isWaitingToValidate={isWaitingToValidate}
                editorRef={monacoEditorRef}
                code={functionNode.code!}
                editorId={`${fnEnvironment}/${fnInfo.name}`}
                document={editorDocument}
                readOnly={readOnly}
                isLoading={fnEnvironment === null}
                onCodeChange={(code) => {
                  setFunctionNode((old) => ({ ...old!, code }));
                }}
                setCodeHasError={(bool) => {
                  setCodeHasError(bool);
                }}
                setIsWaitingToValidate={setIsWaitingToValidate}
                onCodeValid={description.describe}
              />

              <PanelResizeHandle
                label={
                  suggestions.panel
                    ? t('Resize the code and the suggested code')
                    : t('Resize the code and the inputs')
                }
                {...between(stacked, 'code-panel', 'side-panel')}
              />

              {!!suggestions.panel && (
                <SuggestedCodePanel
                  stacked={stacked}
                  panel={suggestions.panel}
                  language={fnLanguage}
                  isFetching={suggestions.isFetching}
                  onApply={suggestions.apply}
                  onPrompt={suggestions.suggest}
                  onClose={() => {
                    suggestions.toggle({ action: 'close' });
                  }}
                />
              )}

              <RunSection
                buttons={{
                  namedValues,
                  runBtnState: run,
                  handleRun: runs.run,
                  isComputing: runs.isComputing,
                  handleAbort: runs.abort,
                  fnId: functionId,
                  isSaving: saves.isSaving,
                  ...(!readOnly && { saveBtnState: save }),
                  handleSave: saves.openSaveModal,
                  isDeleting,
                  deleteBtnState,
                  handleDelete: remove,
                  handleShare: onShare,
                }}
                inputsOf={editedOf}
                inputs={{
                  namedValues,
                  setNamedValues,
                  errorsMap: inputErrors,
                  validateField,
                  onFieldValidationChange: onValidationChange,
                }}
                outputs={{
                  outputs: signature.outputs,
                  results: runs.testResults,
                  isComputing: runs.isComputing,
                  isPreview: runs.previewCode !== null,
                }}
              />
            </PanelGroup>
          </Panel>
          <PanelResizeHandle
            label={t('Resize the console')}
            orientation="horizontal"
            adjacentPanelIds={{
              top: 'top-level-panel',
              bottom: 'console-panel',
            }}
          />

          <ConsolePanel
            logs={consoleLogs}
            isRunning={runs.isComputing}
            onClear={clearConsole}
            onGoTo={(line, column) =>
              monacoEditorRef.current?.setCursorPosition(line, column)
            }
          />
        </PanelGroup>
      </WithBrickBanner>
      {onShare && (
        <ShareTabDialog
          title={fnInfo.name}
          org={fnInfo.org}
          bucket={fnInfo.bucket}
          item={{ kind: 'brick', title: fnInfo.name }}
          opened={sharing}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  );
}
