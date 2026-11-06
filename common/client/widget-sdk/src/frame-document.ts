// The outside widgets' frame: one file of the app's own, widget-frame.html, with its
// bootstrap inline and its own CSP, which the edition serves at its base. An iframe with
// FRAME_SANDBOX loads it, so it runs in an opaque origin. The bootstrap waits for the host's `load`,
// leaves the port on the window for the widget's script (PORT_GLOBAL), and runs the package's
// stylesheet and script from blob: URLs: a script from the app's origin would be a cross-origin load
// from the opaque one, which the app's files' CORP `same-origin` refuses. It forwards the frame's
// uncaught errors to the host as `error`.
//
// The policy has no connect-src, so nothing in the frame can fetch, open a socket or send a beacon,
// and loads images and fonts only from data: and blob: URLs. What it doesn't stop: a widget can
// navigate its own frame, once, since the host then stops it (host.ts), and CSP doesn't cover
// WebRTC. The file's CORP is `cross-origin` (FRAME_HEADERS): under the page's COEP, Firefox checks
// it against the frame's opaque origin, and refuses the frame with `same-origin`.
import { LOAD, PORT_GLOBAL } from './protocol.ts';

/**
 * What the frame's bootstrap posts as an `error` when a widget fails with no text of its own, or its
 * script doesn't load: the host tells these from a widget's own message, so the app can say them in
 * its language.
 */
export const FRAME_FAILURES = {
  script: "The widget's script failed",
  code: "The widget's code failed",
  load: "The widget's script didn't load",
} as const;

/** The frame's file, at the app's base. */
export const FRAME_FILE = 'widget-frame.html';

/**
 * The frame's bootstrap, inline in its document. It's a string rather than code, so its hash, in
 * FRAME_POLICY, is the same wherever it's read; test/frame-document.test.ts checks the hash.
 */
export const FRAME_SCRIPT = `(() => {
  'use strict';
  const onLoad = (event) => {
    const data = event.data;
    if (event.source !== window.parent || event.ports.length !== 1 || typeof data !== 'object' || data === null || data.type !== ${JSON.stringify(LOAD)} || typeof data.script !== 'string') {
      return;
    }
    window.removeEventListener('message', onLoad);
    const port = event.ports[0];
    const fail = (message) => port.postMessage({ type: 'error', message });
    // What a thrown or rejected value says: its own text, an error's message, from this realm or
    // another, or a short JSON of any other value; nothing for a value with no text, such as undefined
    const reasonOf = (value) => {
      if (typeof value === 'string') {
        return value;
      }
      if (typeof value === 'object' && value !== null && typeof value.message === 'string') {
        return value.message;
      }
      if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
      }
      try {
        const json = JSON.stringify(value);
        return typeof json === 'string' && !['{}', '[]', 'null'].includes(json) ? json.slice(0, 200) : '';
      } catch {
        return '';
      }
    };
    window.addEventListener('error', (error) => fail(reasonOf(error.message) || ${JSON.stringify(FRAME_FAILURES.script)}));
    window.addEventListener('unhandledrejection', (rejection) => fail(reasonOf(rejection.reason) || ${JSON.stringify(FRAME_FAILURES.code)}));
    Object.defineProperty(window, ${JSON.stringify(PORT_GLOBAL)}, { value: port });
    const url = (text, type) => URL.createObjectURL(new Blob([text], { type }));
    if (typeof data.stylesheet === 'string') {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url(data.stylesheet, 'text/css');
      document.head.append(link);
    }
    const script = document.createElement('script');
    script.src = url(data.script, 'text/javascript');
    script.onerror = () => fail(${JSON.stringify(FRAME_FAILURES.load)});
    document.head.append(script);
  };
  window.addEventListener('message', onLoad);
})();`;

/** FRAME_SCRIPT's SHA-256, as CSP spells a hash source. */
export const FRAME_SCRIPT_HASH = 'sha256-XDKz1uiVcTljyBn6Yo2cDz30qYSCopDk4DtrqldBo9g=';

/**
 * The frame's base style: no margins, a transparent page, and the app's text colour and font from the
 * theme's variables, which the SDK sets. The body is a flow root, so the margins of its first and last
 * children, such as a paragraph's or a heading's, stay inside it rather than collapse through it:
 * the height the SDK posts is the body's, and an input's frame takes it, so it must hold them.
 */
export const FRAME_STYLE =
  'html,body{margin:0;padding:0;background:transparent}' +
  'body{display:flow-root;color:var(--mq-color-text,CanvasText);font-family:var(--mq-font-family,system-ui,sans-serif);font-size:var(--mq-font-size,14px)}';

/** The frame's document, which the edition serves as FRAME_FILE with FRAME_HEADERS. */
export const FRAME_DOCUMENT = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Widget</title>
    <style>${FRAME_STYLE}</style>
    <script>${FRAME_SCRIPT}</script>
  </head>
  <body></body>
</html>
`;

const POLICY: Readonly<Record<string, readonly string[]>> = {
  // No connect-src, frame-src, worker-src or media-src of its own: none of them, from anywhere
  'default-src': ["'none'"],
  // The bootstrap, and the package's script, which it runs from a blob: URL
  'script-src': [`'${FRAME_SCRIPT_HASH}'`, 'blob:'],
  // The base style, the stylesheet from a blob: URL, and the style elements and attributes widgets set
  'style-src': ["'unsafe-inline'", 'blob:'],
  // Bricks' images reach widgets as data: URIs, and blob: URLs are objects the frame made itself
  'img-src': ['data:', 'blob:'],
  'font-src': ['data:', 'blob:'],
  'form-action': ["'none'"],
  'base-uri': ["'none'"],
  // Only the app's own pages may frame it
  'frame-ancestors': ["'self'"],
};

/** The frame's CSP, which the edition sends with FRAME_FILE, with the isolation headers its other files get. */
export const FRAME_POLICY = Object.entries(POLICY)
  .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
  .join('; ');

/**
 * The frame's own headers, which the edition sends with FRAME_FILE over the isolation headers its
 * other files get: its CSP, and CORP `cross-origin`. Under the page's COEP, Firefox checks the
 * frame's CORP against the frame's opaque origin, so `same-origin` refuses it there. The file is
 * only the bootstrap, and frame-ancestors still lets only the app's own pages frame it.
 */
export const FRAME_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': FRAME_POLICY,
  'Cross-Origin-Resource-Policy': 'cross-origin',
};
