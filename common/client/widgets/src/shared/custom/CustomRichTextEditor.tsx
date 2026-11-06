import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Input } from '@mantine/core';
import { getTaskListExtension, Link, RichTextEditor } from '@mantine/tiptap';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { Color } from '@tiptap/extension-color';
import { Highlight } from '@tiptap/extension-highlight';
import { Subscript as SubScript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList as TipTapTaskList } from '@tiptap/extension-task-list';
import { TextAlign } from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Underline } from '@tiptap/extension-underline';
import { useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import DOMPurify from 'dompurify';
import py from 'highlight.js/lib/languages/python';
import ts from 'highlight.js/lib/languages/typescript';
import { createLowlight } from 'lowlight';
import { marked } from 'marked';
import TurndownService from 'turndown';

import { useChartLook } from '../chart-theme.ts';

interface CustomRichTextEditorProps {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  'data-tour'?: string;
  valueFormat?: 'html' | 'markdown';
  border?: CSSProperties['border'];
  backgroundColor?: CSSProperties['backgroundColor'];
}

const turndownService = new TurndownService({
  codeBlockStyle: 'fenced',
});
const lowlight = createLowlight();
lowlight.register({ ts, py });

// StarterKit 3 adds Link, Underline and TrailingNode. The editor adds its own Link (Mantine's) and
// Underline, and TrailingNode would append an empty paragraph to a value that ends in another block,
// so the three stay off, as in StarterKit 2.
const STARTER_KIT = {
  link: false,
  underline: false,
  trailingNode: false,
} as const;

const EXTENSION_TOOLBAR_MAP = {
  html: {
    extensions: [
      StarterKit.configure({ ...STARTER_KIT, codeBlock: false }),
      Highlight,
      CodeBlockLowlight.configure({ lowlight }),
      TextStyle,
      Color,
      getTaskListExtension(TipTapTaskList),
      TaskItem.configure({
        nested: true,
        HTMLAttributes: {
          class: 'rich-text-item',
        },
      }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Superscript,
      SubScript,
    ],
    Toolbar: (colorPickerColors: string[]) => (
      <>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Bold />
          <RichTextEditor.Italic />
          <RichTextEditor.Underline />
          <RichTextEditor.Strikethrough />
          <RichTextEditor.ClearFormatting />
          <RichTextEditor.Highlight />
        </RichTextEditor.ControlsGroup>

        <RichTextEditor.ControlsGroup>
          <RichTextEditor.AlignLeft />
          <RichTextEditor.AlignCenter />
          <RichTextEditor.AlignJustify />
          <RichTextEditor.AlignRight />
        </RichTextEditor.ControlsGroup>

        <RichTextEditor.ControlsGroup>
          <RichTextEditor.TaskList />
          <RichTextEditor.TaskListLift />
          <RichTextEditor.TaskListSink />
          <RichTextEditor.Subscript />
          <RichTextEditor.Superscript />
        </RichTextEditor.ControlsGroup>

        <RichTextEditor.ControlsGroup>
          <RichTextEditor.ColorPicker colors={colorPickerColors} />

          <RichTextEditor.UnsetColor />
        </RichTextEditor.ControlsGroup>
      </>
    ),
  },
  markdown: {
    extensions: [StarterKit.configure(STARTER_KIT)],
    Toolbar: (_: string[]) => null,
  },
};

/**
 * The editor's HTML without the `dir="auto"` it gives each block to show it in its own text's
 * direction, so the value it sends is the HTML the user wrote, as before: a value read back without
 * it gets it again.
 */
export function withoutAutoDirection(html: string): string {
  if (!html.includes('dir="auto"')) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content
    .querySelectorAll('[dir="auto"]')
    .forEach((element) => element.removeAttribute('dir'));
  return template.innerHTML;
}

const toHtml = (value: string, valueFormat: 'html' | 'markdown') =>
  valueFormat === 'markdown'
    ? (marked.parse(value, { async: false }) as string)
    : value;

export const CustomRichTextEditor = ({
  value: initValue,
  onChange,
  readOnly,
  valueFormat = 'html',
  border,
  backgroundColor,
  ...props
}: CustomRichTextEditorProps) => {
  // ** global state ** //
  const look = useChartLook();

  // ** local state ** //
  const value = toHtml(initValue, valueFormat);
  // The value the editor's document shows: the one it was given last, or the one it sent last
  const shown = useRef(initValue);

  const editor = useEditor({
    extensions: [
      Underline,
      Link,
      ...EXTENSION_TOOLBAR_MAP[valueFormat].extensions,
    ],
    editable: !readOnly,
    // Each block in its own text's direction, so that a paragraph in Arabic or Hebrew reads right
    // to left among English ones
    textDirection: 'auto',
    content: DOMPurify.sanitize(value),
    // Mantine 7's controls read their active state from the editor as they render, and tiptap 3
    // renders again on a transaction only when asked to
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) =>
      handleChange(withoutAutoDirection(editor.getHTML())),
  });

  // tiptap reads `content` only when it creates the editor, and a widget stays mounted across runs,
  // so a new value goes into the document here. The value the editor just sent comes back
  // as `value` and is left alone, so an editable instance keeps its cursor.
  useEffect(() => {
    if (!editor || editor.isDestroyed || initValue === shown.current) return;
    shown.current = initValue;
    editor.commands.setContent(
      DOMPurify.sanitize(toHtml(initValue, valueFormat)),
      { emitUpdate: false }
    );
  }, [editor, initValue, valueFormat]);

  // ** local vars ** //
  const colorPickerColors = [
    ...look.colors,
    'var(--mantine-primary-color-filled)',
    'var(--mantine-color-text)',
    'var(--mantine-color-white)',
    'var(--mantine-color-black)',
  ];

  // ** handlers ** //
  const handleChange = (newVal: string) => {
    const formattedVal =
      valueFormat === 'markdown' ? turndownService.turndown(newVal) : newVal;

    if (newVal === value) return;
    shown.current = formattedVal;
    onChange?.(formattedVal);
  };

  return (
    <RichTextEditor
      {...props}
      editor={editor}
      styles={{
        root: { border },
        content: { backgroundColor },
      }}
    >
      {!readOnly && (
        <RichTextEditor.Toolbar sticky stickyOffset={60}>
          {EXTENSION_TOOLBAR_MAP[valueFormat].Toolbar(colorPickerColors)}

          <RichTextEditor.ControlsGroup>
            <RichTextEditor.H1 />
            <RichTextEditor.H2 />
            <RichTextEditor.H3 />
            <RichTextEditor.H4 />
          </RichTextEditor.ControlsGroup>

          <RichTextEditor.ControlsGroup>
            <RichTextEditor.CodeBlock />
            <RichTextEditor.Blockquote />
            <RichTextEditor.Hr />
            <RichTextEditor.BulletList />
            <RichTextEditor.OrderedList />
          </RichTextEditor.ControlsGroup>

          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Link />
            <RichTextEditor.Unlink />
          </RichTextEditor.ControlsGroup>

          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Undo />
            <RichTextEditor.Redo />
          </RichTextEditor.ControlsGroup>
        </RichTextEditor.Toolbar>
      )}

      <RichTextEditor.Content />
    </RichTextEditor>
  );
};

export const CustomRichTextEditorInput = ({
  label,
  required,
  error,
  ...props
}: CustomRichTextEditorProps & {
  label?: ReactNode;
  required?: boolean;
  error?: string | null;
}) => (
  <Input.Wrapper
    label={label}
    error={error}
    required={required}
    withAsterisk={required}
  >
    <CustomRichTextEditor {...props} />
  </Input.Wrapper>
);
