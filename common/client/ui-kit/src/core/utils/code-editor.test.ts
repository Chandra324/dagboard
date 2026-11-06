// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { inCodeEditor } from './code-editor.ts';

/** A key pressed in an element, as the document sees it. */
function keyIn(element: Element): KeyboardEvent {
  let seen: KeyboardEvent | undefined;
  const listener = (event: KeyboardEvent) => (seen = event);
  document.addEventListener('keydown', listener);
  element.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
  document.removeEventListener('keydown', listener);
  return seen!;
}

describe('inCodeEditor', () => {
  it("is true for a key in Monaco's EditContext div, which is neither a field nor content-editable", () => {
    const editor = document.body.appendChild(document.createElement('div'));
    editor.className = 'monaco-editor';
    editor.innerHTML = '<div class="overflow-guard"><div class="native-edit-context" tabindex="0"></div></div>';
    try {
      expect(inCodeEditor(keyIn(editor.querySelector('.native-edit-context')!))).toBe(true);
    } finally {
      editor.remove();
    }
  });

  it('is false for a key on the page', () => {
    const button = document.body.appendChild(document.createElement('button'));
    try {
      expect(inCodeEditor(keyIn(button))).toBe(false);
      expect(inCodeEditor(keyIn(document.body))).toBe(false);
    } finally {
      button.remove();
    }
  });
});
