/**
 * Whether a key goes to a code editor, so a page's one-key shortcut leaves it to the editor. Monaco
 * types through the browser's EditContext where it has one, as Chromium does, in a div that is
 * neither a field nor content-editable, which Mantine's useHotkeys would take for the page.
 */
export function inCodeEditor(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('.monaco-editor') !== null;
}
