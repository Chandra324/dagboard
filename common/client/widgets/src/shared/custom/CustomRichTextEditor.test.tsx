// @vitest-environment jsdom
// The rich text editor imports tiptap's extensions by name: tiptap 3 publishes some with no
// default export, TextStyle's among them, and a default import of one crashes every overlay that
// loads the editor, as Settings' and Save's forms do.
// On tiptap 3, the editor keeps StarterKit 2's extensions, and Mantine 7's toolbar still
// shows what's active. jsdom provides the browser globals that React, Mantine and ProseMirror read.
import { act, useState, type ReactNode } from 'react';
import { MantineProvider } from '@mantine/core';
import type { Editor } from '@tiptap/react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChartThemeProvider } from '../chart-theme.ts';
import {
  CustomRichTextEditor,
  CustomRichTextEditorInput,
  withoutAutoDirection,
} from './CustomRichTextEditor.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// Each package with its named exports alone, as tiptap 3 publishes TextStyle's
const { named } = vi.hoisted(() => ({
  named: async (load: () => Promise<Record<string, unknown>>) => {
    const { default: _, ...exports } = await load();
    return exports;
  },
}));
vi.mock('@tiptap/extension-code-block-lowlight', (load) => named(load));
vi.mock('@tiptap/extension-color', (load) => named(load));
vi.mock('@tiptap/extension-highlight', (load) => named(load));
vi.mock('@tiptap/extension-subscript', (load) => named(load));
vi.mock('@tiptap/extension-superscript', (load) => named(load));
vi.mock('@tiptap/extension-task-item', (load) => named(load));
vi.mock('@tiptap/extension-task-list', (load) => named(load));
vi.mock('@tiptap/extension-text-align', (load) => named(load));
vi.mock('@tiptap/extension-text-style', (load) => named(load));
vi.mock('@tiptap/extension-underline', (load) => named(load));
vi.mock('@tiptap/starter-kit', (load) => named(load));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const Providers = ({ children }: { children: ReactNode }) => (
  <MantineProvider>
    <ChartThemeProvider
      value={{ withColorAxis: {}, withoutColorAxis: { colors: ['red'] } }}
    >
      {children}
    </ChartThemeProvider>
  </MantineProvider>
);

/** Draws the editor with the value, keeping the values it sends. */
function draw(
  value: string,
  valueFormat?: 'html' | 'markdown',
  readOnly?: boolean
) {
  const sent: string[] = [];
  act(() =>
    root.render(
      <Providers>
        <CustomRichTextEditor
          value={value}
          valueFormat={valueFormat}
          readOnly={readOnly}
          onChange={(next) => sent.push(next)}
        />
      </Providers>
    )
  );
  return sent;
}

/** The editor that tiptap attaches to its document's element. */
const editorOf = () =>
  (container.querySelector('.ProseMirror') as HTMLElement & { editor: Editor })
    .editor;

const control = (label: string) => {
  const found = container.querySelector<HTMLButtonElement>(
    `[aria-label="${label}"]`
  );
  if (!found) throw new Error(`no ${label} control`);
  return found;
};

describe('CustomRichTextEditor', () => {
  it("loads with tiptap's named exports alone", () => {
    expect(CustomRichTextEditor).toBeTypeOf('function');
    expect(CustomRichTextEditorInput).toBeTypeOf('function');
  });

  it.each(['html', 'markdown'] as const)(
    'draws a %s value with no duplicate extension',
    (valueFormat) => {
      const warn = vi.spyOn(console, 'warn');
      draw('<h2>Title</h2><p>Some <strong>bold</strong> text</p>', valueFormat);

      expect(container.querySelector('.ProseMirror h2')?.textContent).toBe(
        'Title'
      );
      expect(container.querySelector('.ProseMirror strong')?.textContent).toBe(
        'bold'
      );
      expect(warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Duplicate extension names')
      );
    }
  );

  it('shows a control active once it is clicked, and leaves the value as it is', () => {
    const sent = draw('<h2>Title</h2>');
    expect(control('Bold').dataset.active).toBeUndefined();

    act(() => control('Bold').click());

    expect(control('Bold').dataset.active).toBe('true');
    // No empty paragraph appended after the heading
    expect(sent).toEqual([]);
    expect(container.querySelector('.ProseMirror')?.innerHTML).toBe(
      '<h2 dir="auto">Title</h2>'
    );
  });

  it("shows each block in its own text's direction, and sends the value without it", () => {
    const sent = draw(
      '<p>المبيعات ارتفعت.</p><ul><li><p>English</p></li></ul>'
    );
    const blocks = [
      ...container.querySelectorAll('.ProseMirror p, .ProseMirror li'),
    ];
    expect(blocks.map((block) => block.getAttribute('dir'))).toEqual([
      'auto',
      'auto',
      'auto',
    ]);

    act(() => {
      editorOf().commands.focus('end');
      editorOf().commands.insertContent('!');
    });

    expect(sent).toEqual([
      '<p>المبيعات ارتفعت.</p><ul><li><p>English!</p></li></ul>',
    ]);
  });

  it('keeps a direction other than auto in the value it sends', () => {
    expect(
      withoutAutoDirection('<p dir="rtl">a</p><p dir="auto">b dir="auto"</p>')
    ).toBe('<p dir="rtl">a</p><p>b dir="auto"</p>');
  });

  // A Markdown or Rich Text widget stays mounted across runs
  it.each([
    ['markdown', '# First', '# Second <script>bad()</script>'],
    ['html', '<h1>First</h1>', '<h1>Second</h1><img src=x onerror="bad()">'],
  ] as const)(
    'shows a new %s value once it is given one, sanitized',
    (valueFormat, first, second) => {
      draw(first, valueFormat, true);
      expect(container.querySelector('.ProseMirror h1')?.textContent).toBe(
        'First'
      );

      const sent = draw(second, valueFormat, true);

      expect(container.querySelector('.ProseMirror h1')?.textContent).toBe(
        'Second'
      );
      const html = container.querySelector('.ProseMirror')?.innerHTML ?? '';
      expect(html).not.toContain('bad()');
      expect(sent).toEqual([]);
    }
  );

  it.each(['html', 'markdown'] as const)(
    'keeps the cursor of an editable %s editor given back the value it sent',
    (valueFormat) => {
      const sent: string[] = [];
      const Controlled = () => {
        const [value, setValue] = useState(
          valueFormat === 'markdown' ? 'Hello' : '<p>Hello</p>'
        );
        return (
          <CustomRichTextEditor
            value={value}
            valueFormat={valueFormat}
            onChange={(next) => {
              sent.push(next);
              setValue(next);
            }}
          />
        );
      };
      act(() =>
        root.render(
          <Providers>
            <Controlled />
          </Providers>
        )
      );
      const editor = editorOf();
      const setContent = vi.spyOn(editor.commands, 'setContent');

      act(() => {
        editor.commands.focus('end');
        editor.commands.insertContent(' world');
      });

      expect(sent).toEqual([
        valueFormat === 'markdown' ? 'Hello world' : '<p>Hello world</p>',
      ]);
      expect(setContent).not.toHaveBeenCalled();
      expect(editor.state.selection.from).toBe('Hello world'.length + 1);
      expect(container.querySelector('.ProseMirror')?.textContent).toBe(
        'Hello world'
      );
    }
  );
});
