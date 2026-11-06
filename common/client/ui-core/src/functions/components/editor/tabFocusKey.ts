/**
 * The key that toggles whether Tab moves the focus out of the code editor or indents: Monaco's
 * own, Ctrl + M, which is Ctrl + Shift + M on a Mac, where ⌘ + M minimizes the window. It is a
 * module of its own so the Keyboard shortcuts page can name the key without loading the editor.
 */
export function tabFocusKey(
  userAgent: string = globalThis.navigator?.userAgent ?? ''
): string {
  return /Mac|iPhone|iPad/.test(userAgent) ? 'Ctrl + Shift + M' : 'Ctrl + M';
}
