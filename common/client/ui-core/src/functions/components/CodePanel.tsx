import { t } from '@microquant/model/core/i18n/locale';
import type { RefObject } from 'react';
import { Flex } from '@mantine/core';
import { CommonLoadingBar } from '@microquant/ui-kit/core/common/common-loaders/CommonLoadingBar.tsx';
import Panel from '@microquant/ui-kit/core/common/resizable-panels/Panel.tsx';
import { ASSISTANT_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { editorLanguage, type BrickLanguage } from '../brick-language.ts';
import { BrickLanguageField } from './BrickLanguage.tsx';
import MonacoEditor, { type MonacoEditorRef } from './editor/MonacoEditor.tsx';

/**
 * The brick page's code: its editor, under a bar while the code is checked, with the brick's
 * language and, where the app has its own assistant, Suggest Code in the panel's header.
 */
export function CodePanel({
  stacked,
  languages,
  language,
  onLanguageChange,
  suggestCode,
  isWaitingToValidate,
  editorRef,
  code,
  editorId,
  document,
  readOnly,
  isLoading,
  onCodeChange,
  setCodeHasError,
  setIsWaitingToValidate,
  onCodeValid,
}: {
  /** Whether the page's panels stack, as on a phone */
  stacked: boolean;
  languages: BrickLanguage[];
  /** The brick's language, if it's known */
  language: string | undefined;
  onLanguageChange: ((language: string) => void) | undefined;
  /** Suggest Code's button, where the app has its own assistant, which opens its panel */
  suggestCode: { label: string; disabled: boolean; onOpen: () => void } | undefined;
  isWaitingToValidate: boolean;
  editorRef: RefObject<MonacoEditorRef | null>;
  code: string;
  /** The runtime and the name of the brick, which the editor checks the code for */
  editorId: string;
  /** What the editor's code is, whose change starts its undo history again */
  document: string;
  readOnly: boolean;
  /** Whether the editor waits for the brick's runtime */
  isLoading: boolean;
  onCodeChange: (code: string) => void;
  setCodeHasError: (hasError: boolean) => void;
  setIsWaitingToValidate: (waits: boolean) => void;
  onCodeValid: (code: string) => void;
}) {
  return (
    <Panel
      order={2}
      panelId="code-panel"
      defaultSize={stacked ? 45 : 65}
      withCard
      title={t('Code')}
      withScrollArea={false}
      cardProps={{ withBorder: true }}
      // The app's own assistant suggests code
      panelActions={[
        {
          type: 'node',
          node: (
            <BrickLanguageField
              key="language"
              languages={languages}
              language={language}
              onChange={onLanguageChange}
            />
          ),
        },
        ...(suggestCode
          ? [
              {
                btnType: 'action-icon',
                label: suggestCode.label,
                tooltip: suggestCode.label,
                icon: ASSISTANT_ICON,
                onClick: suggestCode.onOpen,
                disabled: suggestCode.disabled,
                variant: 'subtle',
                type: 'object',
                'data-tour': 'function-ai-code',
              } as const,
            ]
          : []),
      ]}
    >
      <Flex h="100%" style={{ position: 'relative' }}>
        <CommonLoadingBar
          isLoading={isWaitingToValidate}
          position="absolute"
          location="top"
          size="xs"
        />

        <MonacoEditor
          ref={editorRef}
          code={code}
          language={editorLanguage(language)}
          functionId={editorId}
          document={document}
          readOnly={readOnly}
          onCodeChange={onCodeChange}
          isLoading={isLoading}
          setCodeHasError={setCodeHasError}
          setIsWaitingToValidate={setIsWaitingToValidate}
          onCodeValid={onCodeValid}
        />
      </Flex>
    </Panel>
  );
}
