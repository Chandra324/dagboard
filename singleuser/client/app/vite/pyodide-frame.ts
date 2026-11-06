// The Pyodide hosts' frame: a Vite plugin that serves @microquant/pyodide-host's frame
// document at <base>pyodide-frame.html in dev, and writes it into the build, where the release
// lists it and the Service Worker keeps it with the app's other files, so bricks run offline. The
// headers plugin gives it the frame's own headers (vite/headers.ts), as the host does (README,
// "Hosting it"). src/workers.ts starts the Pyodide hosts in it, but in `vite dev`.
import { FRAME_DOCUMENT, FRAME_FILE } from '@microquant/pyodide-host/frame-document';
import type { Plugin, ResolvedConfig } from 'vite';

export { FRAME_FILE as PYODIDE_FRAME_FILE };

/** Serves the frame's document at <base>pyodide-frame.html in `vite dev`, and writes it to <outDir>/pyodide-frame.html in the build. */
export function pyodideFrame(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'pyodide-frame',
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      const path = `${config.base}${FRAME_FILE}`;
      server.middlewares.use((req, res, next) => {
        if (req.url === undefined || new URL(req.url, 'http://app').pathname !== path) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(FRAME_DOCUMENT);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: FRAME_FILE, source: FRAME_DOCUMENT });
    },
  };
}
