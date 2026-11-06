/** The modifier keys of a keydown, from the DOM's event or React's. */
type ModifiedKey = {
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  getModifierState?(key: 'AltGraph'): boolean;
};

/**
 * Whether a key is held with Ctrl, ⌘ or Alt, which makes it the browser's or the system's
 * shortcut: Ctrl/⌘ + and − zoom the page, Alt + ← and → go back and forward, as ⌘ + ← and → do
 * on a Mac. A handler of the plain key, such as an arrow that moves the focus or a + that zooms a
 * view, leaves such a key to the browser. AltGr, which types characters on many layouts and
 * reports Ctrl and Alt as well, isn't one.
 */
export function withBrowserModifier(event: ModifiedKey): boolean {
  if (event.getModifierState?.('AltGraph')) return false;
  return event.ctrlKey || event.metaKey || event.altKey;
}
