// The browser's bar follows the scheme the app shows. The release build's theme-color metas
// (vite/web-manifest.ts) follow the system's scheme, as index.html's first paint does. Once the app
// shows its own, which Settings → Appearance can pick against the system's, each meta takes the
// colour of the page's body, which is the appearance's too. Mantine sets the scheme on the page in
// its provider's effect, after this component's, so the colour is read on the next frame.
import { useComputedColorScheme, useMantineTheme } from '@mantine/core';
import { useEffect } from 'react';

/** Sets every theme-color meta of `doc` to its body's background, once it has one. */
export function followBodyColor(doc: Document = document) {
  const color = doc.body && doc.defaultView?.getComputedStyle(doc.body).backgroundColor;
  if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return;
  for (const meta of doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    if (meta.content !== color) meta.content = color;
  }
}

/** Keeps the theme-color metas on the body's colour in the scheme the app shows. */
export function ThemeColor() {
  const scheme = useComputedColorScheme();
  const theme = useMantineTheme();
  useEffect(() => {
    if (!document.querySelector('meta[name="theme-color"]')) return;
    const frame = requestAnimationFrame(() => followBodyColor());
    return () => cancelAnimationFrame(frame);
  }, [scheme, theme]);
  return null;
}
