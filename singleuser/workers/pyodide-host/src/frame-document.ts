// The Pyodide hosts' frame: one file of the app's own, pyodide-frame.html, with its
// bootstrap inline and its own headers, which the app serves at its base. The `sandbox
// allow-scripts` of its CSP gives it an opaque origin, where IndexedDB, the origin's private file
// system and the Cache API throw, and so do they in the workers it starts, so a brick can't reach
// the workspace. The window frames it without the sandbox attribute, since a Service Worker serves
// no navigation into a frame that the attribute sandboxes, and the app runs bricks offline: the
// header sandboxes it all the same, and the window checks that it did, with the program's `ready`
// (frame.ts).
//
// The bootstrap waits for the window's LOAD, leaves the port on the window for the program
// (PORT_GLOBAL), and runs the program, which LOAD brings, from a blob: URL. The program comes from
// the window's own release, so a frame that the Service Worker serves from a newer one runs it too.
//
// The policy lets the frame run the program and start workers from blob: URLs, or from data: URLs
// in WebKit, which refuses blob: workers here. The workers inherit the policy, which lets them
// import scripts from such URLs, compile WebAssembly and call any host, as bricks do.
// Nothing loads from the app's origin, which is another origin to the frame: the window fetches the
// hosts' files for them (relay.ts). Its CORP is `cross-origin`, as the outside widgets' frame's
// is, since under the page's COEP Firefox checks the frame's CORP against its opaque origin.

/** The frame's file, at the app's base. */
export const FRAME_FILE = 'pyodide-frame.html';

/** What the window posts to the frame, with the program and the port the frame answers on. */
export const FRAME_LOAD = 'mq-pyodide-frame:load';

/** Where the bootstrap leaves the port for the program, on the frame's window. */
export const PORT_GLOBAL = '__mqPyodideFramePort';

/**
 * The frame's bootstrap, inline in its document. It's a string rather than code, so its hash, in
 * FRAME_POLICY, is the same wherever it's read; test/frame-document.test.ts checks the hash.
 */
export const FRAME_SCRIPT = `(() => {
  'use strict';
  const onLoad = (event) => {
    const data = event.data;
    if (event.source !== window.parent || event.ports.length !== 1 || typeof data !== 'object' || data === null || data.type !== ${JSON.stringify(FRAME_LOAD)} || typeof data.program !== 'string') {
      return;
    }
    window.removeEventListener('message', onLoad);
    Object.defineProperty(window, ${JSON.stringify(PORT_GLOBAL)}, { value: event.ports[0] });
    const script = document.createElement('script');
    script.src = URL.createObjectURL(new Blob([data.program], { type: 'text/javascript' }));
    document.head.append(script);
  };
  window.addEventListener('message', onLoad);
})();`;

/** FRAME_SCRIPT's SHA-256, as CSP spells a hash source. */
export const FRAME_SCRIPT_HASH = 'sha256-8KCS3jY62R3FdliBStApTP3G0oGV2gxYEgbxH1wo2PY=';

/** The frame's document, which the app serves as FRAME_FILE with FRAME_HEADERS. */
export const FRAME_DOCUMENT = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Pyodide hosts</title>
    <script>${FRAME_SCRIPT}</script>
  </head>
  <body></body>
</html>
`;

const POLICY: Readonly<Record<string, readonly string[]>> = {
  'default-src': ["'none'"],
  // The bootstrap, the program, the hosts' workers and their modules, from blob: URLs, or data: URLs
  // in WebKit, and Pyodide's WebAssembly
  'script-src': [`'${FRAME_SCRIPT_HASH}'`, 'blob:', 'data:', "'wasm-unsafe-eval'"],
  'worker-src': ['blob:', 'data:'],
  // A brick calls the hosts its code names, over HTTP too, which an https page's mixed-content
  // rules already limit to the user's own machine
  'connect-src': ['https:', 'http:'],
  'form-action': ["'none'"],
  'base-uri': ["'none'"],
  // Only the app's own pages may frame it
  'frame-ancestors': ["'self'"],
  // An opaque origin, with scripts and nothing else
  sandbox: ['allow-scripts'],
};

/** The frame's CSP, which the app sends with FRAME_FILE, with the isolation headers its other files get. */
export const FRAME_POLICY = Object.entries(POLICY)
  .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
  .join('; ');

/**
 * The frame's own headers, which the app sends with FRAME_FILE over the isolation headers its other
 * files get: its CSP, and CORP `cross-origin`, since Firefox checks the frame's CORP against its
 * opaque origin. frame-ancestors still lets only the app's own pages frame it.
 */
export const FRAME_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': FRAME_POLICY,
  'Cross-Origin-Resource-Policy': 'cross-origin',
};
