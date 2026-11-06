// Starts loading the fonts of fonts.css as soon as the edition's script runs. A @font-face
// file loads only once text that names it lays out, and the app lays out its text only once the
// backend answers, seconds into a first load whose Pyodide download competes for the network. The
// text then shows in a system font and moves when Geist swaps in, which counts as layout shift.
// Where the font's file is slower than the backend, the edition renders once the fonts have loaded,
// for at most FONTS_WAIT_MS.

/** The faces fonts.css declares, as FontFaceSet.load names them. */
export const FONT_FACES = ["1em 'Geist'", "1em 'Geist Mono'"];

/** How long the app waits for its fonts before it renders, in ms: the block period browsers give a font. */
export const FONTS_WAIT_MS = 3000;

/**
 * Asks the page for each face, so its file loads now, and resolves once each has loaded or failed,
 * or after `wait` ms. A face that can't load leaves the system's font, as before.
 */
export function preloadFonts(fonts: Pick<FontFaceSet, 'load'> | undefined = globalThis.document?.fonts, wait = FONTS_WAIT_MS): Promise<void> {
  const loads = FONT_FACES.map((face) => fonts?.load(face).catch(() => undefined));
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    Promise.all(loads).then(() => undefined),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, wait);
    }),
  ]).finally(() => clearTimeout(timer));
}
