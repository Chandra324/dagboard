import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Box, useComputedColorScheme, useMantineTheme } from '@mantine/core';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as EditorNs, IDisposable, Position } from 'monaco-editor';
import { v4 as uuid } from 'uuid';
import { t } from '@microquant/model/core/i18n/locale';

import { useBackend } from '../../../core/backend/BackendProvider.tsx';

import './MonacoEditor.css';

import { CommonLoadingOverlay } from '@microquant/ui-kit/core/common/common-loaders/CommonLoadingOverlay.tsx';
import { remStringToPxNumber } from '@microquant/ui-kit/core/utils/common-theme-helpers-util.ts';

import { snippets } from './snippets/snippets.ts';
import { tabFocusKey } from './tabFocusKey.ts';
import { MonacoLoadFailed } from './MonacoLoadFailed.tsx';
import { useMonacoLoader } from './useMonacoLoader.ts';

interface Props {
  code: string;
  /** Monaco's language for the code: the brick's, Python by default. */
  language?: 'python' | 'r';
  /**
   * The brick's id, `<runtime>/<name>`, which the syntax check runs the code under. Code shown
   * without one, such as the assistant's read-only suggestion, isn't checked.
   */
  functionId?: string;
  onCodeChange?: (code: string) => void;
  isLoading?: boolean;
  setCodeHasError?: (hasError: boolean) => void;
  setIsWaitingToValidate?: (isWaiting: boolean) => void;
  /** Called with the code each time the latest code passes ValidateSyntax, such as to describe it. */
  onCodeValid?: (code: string) => void;
  readOnly?: boolean;
  /**
   * What the code is, such as a brick's id: once it changes, the undo history starts again from
   * the code then, so Undo never brings back another document's code. The page that shows several
   * keeps one editor, whose model takes each one's code as an edit, which Undo would revert.
   */
  document?: string;
}

export interface MonacoEditorRef {
  setCursorPosition: (line: number, column: number) => void;
}

/**
 * References to help development, ALL ARE VERY HELPFUL SEE ALL 3:
 * https://github.com/suren-atoyan/monaco-react
 * https://codesandbox.io/p/sandbox/onchange-4nf6g?file=%2Fsrc%2FApp.js%3A16%2C7
 * https://microsoft.github.io/monaco-editor/playground.html?source=v0.47.0#example-customizing-the-appearence-tokens-and-colors
 * https://github.com/microsoft/monaco-editor/blob/main/src/basic-languages/python/python.ts
 *
 */
const MonacoEditor = forwardRef<MonacoEditorRef, Props>(
  (
    {
      code,
      language = 'python',
      functionId,
      onCodeChange,
      isLoading = false,
      setCodeHasError,
      setIsWaitingToValidate,
      onCodeValid,
      readOnly = false,
      document,
    },
    ref
  ) => {
    // global state
    const theme = useMantineTheme();
    const colorScheme = useComputedColorScheme();
    const { functionCatalog } = useBackend();
    const monacoLoad = useMonacoLoader();
    const monacoReady = monacoLoad === 'ready';

    // local state
    const validateRef = useRef<(functionId: string, code: string) => void>(undefined);
    const validationTimeoutRef = useRef<NodeJS.Timeout>(undefined);
    const codeRef = useRef(code);
    const cleanupRef = useRef<() => void>(undefined);
    const decoratorationsRef = useRef<EditorNs.IEditorDecorationsCollection>(undefined);
    const setCodeHasErrorRef = useRef(setCodeHasError);
    const setIsWaitingToValidateRef = useRef(setIsWaitingToValidate);
    const onCodeValidRef = useRef(onCodeValid);
    // validate() is made once, on mount, so it reads the port through a ref
    const functionCatalogRef = useRef(functionCatalog);
    const latestRequestRef = useRef('');
    const editorRef = useRef<EditorNs.IStandaloneCodeEditor | null>(null);
    // Whether the code is Python, which the snippets, all in Python, are offered for
    const languageRef = useRef(language);
    const pythonKeyRef = useRef<EditorNs.IContextKey<boolean>>(undefined);
    // Whether the code can't be typed in, which the completion provider, made on mount, reads
    const readOnlyRef = useRef(readOnly);

    const handleOnMount: OnMount = (editor, monaco) => {
      editorRef.current = editor;
      // Code without indentation gets its language's usual one, and not Monaco's 4 for all
      editor.getModel()?.detectIndentation(true, INDENT_SIZE[languageRef.current]);
      if (!cleanupRef.current) {
        const regex = /^SyntaxError at line (\d+), column (\d+): (.*)$/;
        const validate = (functionId: string, code: string) => {
          const latestRequestId = uuid();
          latestRequestRef.current = latestRequestId;
          setIsWaitingToValidateRef.current?.(true);
          decoratorationsRef.current?.clear(); // ref: A.clear
          setCodeHasErrorRef.current?.(false);
          clearTimeout(validationTimeoutRef.current);
          validationTimeoutRef.current = setTimeout(() => {
            functionCatalogRef.current
              .validateSyntax(functionId, code)
              .then(() => {
                if (latestRequestRef.current != latestRequestId) {
                  return;
                }
                decoratorationsRef.current?.clear(); // fixes edge-case where A.set occurs after A.clear occurs
                setCodeHasErrorRef.current?.(false);
                monaco.editor.setModelMarkers(editor.getModel()!, 'owner', []);
                onCodeValidRef.current?.(code);
              })
              .catch((reason) => {
                if (latestRequestRef.current != latestRequestId) {
                  return;
                }
                setCodeHasErrorRef.current?.(true);
                // A failure without a position, such as a network error, which may not be a
                // status, leaves no marker of an earlier check behind
                const message: unknown = reason?.error?.message;
                const matches =
                  typeof message === 'string' ? regex.exec(message) : null;
                if (!matches) {
                  monaco.editor.setModelMarkers(editor.getModel()!, 'owner', []);
                }
                if (matches && matches.length >= 3) {
                  const line = parseInt(matches[1]!);
                  const col = editorColumn(
                    editor.getModel()!,
                    line,
                    parseInt(matches[2]!)
                  );
                  const errMsg = matches[3]!;
                  const markers: EditorNs.IMarkerData[] = [];
                  markers.push({
                    message: errMsg,
                    severity: monaco.MarkerSeverity.Warning,
                    startLineNumber: line,
                    startColumn: col,
                    endLineNumber: line,
                    endColumn: col,
                  });
                  monaco.editor.setModelMarkers(
                    editor.getModel()!,
                    'owner',
                    markers
                  );
                  decoratorationsRef.current =
                    editor.createDecorationsCollection([
                      {
                        range: new monaco.Range(line, col, line, col),
                        options: {
                          linesDecorationsClassName: 'warning-decoration',
                          linesDecorationsTooltip: errMsg,
                          isWholeLine: true,
                        },
                      },
                    ]);
                }
              })
              .finally(() => {
                setIsWaitingToValidateRef.current?.(false);
              });
          }, 800);
        };
        validateRef.current = (functionId, code) => {
          validate(functionId, code);
        };
        // Monaco asks each provider for every Python model on the page, so each editor's answers
        // only for its own code, and only while it can be typed in: two editors, such as the
        // brick's and the assistant's suggestion beside it, would otherwise suggest handle twice
        const completionItemProvider =
          monaco.languages.registerCompletionItemProvider('python', {
            // add auto-complete if "def" is typed and suggest ["handle(<var>) -> <type>:\n  <body>"]
            provideCompletionItems: (model: EditorNs.ITextModel, position: Position) => {
              if (model !== editor.getModel() || readOnlyRef.current) {
                return { suggestions: [] };
              }
              const textUntilPosition = model.getValueInRange({
                startLineNumber: 1,
                startColumn: 1,
                endLineNumber: position.lineNumber,
                endColumn: position.column,
              });
              const match = textUntilPosition.match(/def\s+([^:]*:?)$/);
              if (!match) {
                return { suggestions: [] };
              }
              const word = model.getWordUntilPosition(position);
              const range = {
                startLineNumber: position.lineNumber,
                endLineNumber: position.lineNumber,
                startColumn: word.startColumn,
                endColumn: word.endColumn,
              };
              return {
                suggestions: [
                  {
                    label: 'handle',
                    kind: monaco.languages.CompletionItemKind.Function,
                    documentation: t('The function the app runs for the brick. Its type hints say what each input and output holds.'),
                    insertText: 'handle(${1}) -> ${2}:\n    ',
                    insertTextRules:
                      monaco.languages.CompletionItemInsertTextRule
                        .InsertAsSnippet,
                    range: range,
                  },
                ],
              };
            },
          });

        monaco.editor.defineTheme('mq-dark', {
          base: 'vs-dark',
          inherit: true,
          rules: [],
          colors: {
            'editor.background': theme.colors.dark[6],
          },
        });
        monaco.editor.defineTheme('mq-light', {
          base: 'vs',
          inherit: true,
          rules: [],
          colors: {
            'editor.background': '#ffffff',
          },
        });
        // this is required b/c the theme specified on the component is not applied until after onMount
        monaco.editor.setTheme(colorScheme === 'dark' ? 'mq-dark' : 'mq-light');

        pythonKeyRef.current = editor.createContextKey(
          PYTHON_CODE,
          languageRef.current === 'python'
        );
        // Monaco keeps each action's command in its registry until the action is disposed, and
        // that holds the editor, with the page it was on, after the editor itself is gone
        const snippetActions = addSnippets(editor);

        cleanupRef.current = () => {
          completionItemProvider.dispose();
          snippetActions.forEach((action) => action.dispose());
          clearTimeout(validationTimeoutRef.current);
        };
      }
    };

    // ** effects ** //
    useImperativeHandle(ref, () => ({
      setCursorPosition: (line: number, column: number) => {
        if (editorRef.current) {
          editorRef.current.setPosition({ lineNumber: line, column });
          editorRef.current.revealPositionInCenter({
            lineNumber: line,
            column,
          });
          editorRef.current.focus();
        }
      },
    }));

    useEffect(() => {
      codeRef.current = code;
    }, [code]);
    useEffect(() => {
      languageRef.current = language;
      pythonKeyRef.current?.set(language === 'python');
    }, [language]);
    useEffect(() => {
      readOnlyRef.current = readOnly;
    }, [readOnly]);
    useEffect(() => {
      setCodeHasErrorRef.current = setCodeHasError;
    }, [setCodeHasError]);
    useEffect(() => {
      setIsWaitingToValidateRef.current = setIsWaitingToValidate;
    }, [setIsWaitingToValidate]);
    useEffect(() => {
      onCodeValidRef.current = onCodeValid;
    }, [onCodeValid]);
    useEffect(() => {
      functionCatalogRef.current = functionCatalog;
    }, [functionCatalog]);
    useEffect(() => {
      return () => {
        cleanupRef.current?.();
      };
    }, []);
    // Another document starts the undo history again. The editor takes the code first, in its own
    // effect, which runs before this one in the same render, so the history starts at this code.
    // Monaco detects the indentation only when it makes a model, and the editor keeps one model
    // for every document, so another document, or another language, detects it again from the
    // code then: otherwise Enter and Tab would indent a Python brick shown after an R brick by R's
    // 2 spaces. Edits within a document keep the indentation it has.
    const shownDocument = useRef(document);
    const shownLanguage = useRef(language);
    useEffect(() => {
      const otherDocument = shownDocument.current !== document;
      if (!otherDocument && shownLanguage.current === language) return;
      shownDocument.current = document;
      shownLanguage.current = language;
      const model = editorRef.current?.getModel();
      if (!model) return;
      if (otherDocument) model.setValue(code);
      model.detectIndentation(true, INDENT_SIZE[language]);
    }, [document, language, code]);
    useEffect(() => {
      // if the functionId changes, we want to re-validate b/c it would happen on a save and that means the
      // runtime environment may have changed (note, functionId looks like this 'test.shared/examples/test')
      if (functionId !== undefined) validateRef.current?.(functionId, code);
    }, [functionId, code]);

    return (
      <Box
        data-tour="monaco-editor"
        pos="relative"
        h="100%"
        w="100%"
        style={{ overflow: 'hidden' }}
      >
        <CommonLoadingOverlay visible={isLoading || monacoLoad === 'loading'} zIndex={1} />
        {monacoLoad === 'failed' && <MonacoLoadFailed />}

        {monacoReady && (
          <Editor
            language={language}
            value={code}
            onChange={(val) => {
              onCodeChange?.(val || '');
            }}
            theme={colorScheme === 'dark' ? 'mq-dark' : 'mq-light'}
            loading={t('Loading')}
            options={{
              fontSize: remStringToPxNumber(theme.fontSizes.md),
              scrollbar: {
                useShadows: true,
              },
              overviewRulerLanes: 0,
              minimap: {
                enabled: false,
              },
              scrollBeyondLastLine: false,
              readOnly,
              // Tab indents in the editor, so its name says which key lets Tab leave it
              ariaLabel: t('Code editor. Press {key} to make Tab move the focus out of it, and again to make Tab indent.', {
                key: tabFocusKey(),
              }),
            }}
            onMount={handleOnMount}
          />
        )}
      </Box>
    );
  }
);

MonacoEditor.displayName = 'MonacoEditor';

export default MonacoEditor;

/**
 * Monaco's column, which counts UTF-16 code units, of a syntax error's `column` on `line`, which
 * Python and R count in characters: each character outside the Basic Multilingual Plane before it,
 * such as an emoji, takes two units. A column past the line's end, or on a line the code doesn't
 * have, such as R's end of input, stays as it is past the end.
 */
export function editorColumn(
  model: Pick<EditorNs.ITextModel, 'getLineCount' | 'getLineContent'>,
  line: number,
  column: number
): number {
  if (line < 1 || line > model.getLineCount()) return column;
  const text = model.getLineContent(line);
  let units = 0;
  let characters = 1;
  while (characters < column && units < text.length) {
    units += text.codePointAt(units)! > 0xffff ? 2 : 1;
    characters++;
  }
  return units + 1 + (column - characters);
}

// Each language's usual indentation, in spaces, for code that has none to detect: PEP 8's for
// Python, and the tidyverse style's for R
const INDENT_SIZE: Record<NonNullable<Props['language']>, number> = { python: 4, r: 2 };

// The context key that holds while the editor's code is Python, which the snippets' actions need
const PYTHON_CODE = 'microquantPythonCode';
// When the snippets are offered: on Python code that can change, as Monaco refuses edits to
// read-only code
const SNIPPETS_OFFERED = `${PYTHON_CODE} && !editorReadonly`;

// The snippets' actions are the app's, so their labels are in the user's language, beside
// Monaco's own items, which stay English. A snippet's name is its widget's type, which the app
// shows in English everywhere. The snippets are Python, so the actions are offered only while the
// code is. A snippet replaces the code as an edit, which Undo takes back: setting the editor's
// value instead would clear its undo history. The Snippets item opens the command palette filtered
// by the start of the snippets' labels, in the user's language, so it lists the snippets and only
// them.
function addSnippets(editor: EditorNs.IStandaloneCodeEditor): IDisposable[] {
  const palette = editor.addAction({
    id: 'open-snippet-palette',
    label: t('Snippets'),
    contextMenuGroupId: 'navigation',
    precondition: SNIPPETS_OFFERED,
    run: (ed) => {
      ed.trigger('keyboard', 'editor.action.quickCommand', {});

      const input = document.querySelector<HTMLInputElement>(
        '.quick-input-widget .ibwrapper input'
      );

      if (!input) return;

      input.value = `> ${t('Snippet: {name}', { name: '' }).trim()}`;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
  });

  const snippetActions = snippets.map(({ id, label, code }) =>
    editor.addAction({
      id,
      label: t('Snippet: {name}', { name: label }),
      precondition: SNIPPETS_OFFERED,
      run: (ed) => {
        const model = ed.getModel();
        if (!model) return;

        ed.pushUndoStop();
        ed.executeEdits('snippet', [
          { range: model.getFullModelRange(), text: code, forceMoveMarkers: true },
        ]);
        ed.pushUndoStop();

        const lineCount = code.split('\n').length;

        ed.setPosition({ lineNumber: lineCount + 1, column: 1 });

        ed.focus();
      },
    })
  );
  return [palette, ...snippetActions];
}
