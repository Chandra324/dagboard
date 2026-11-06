// The outside widgets' frame: a Vite plugin that serves @microquant/widget-sdk's frame
// document at <base>widget-frame.html in dev, and writes it into the build, where the release lists
// it and the Service Worker keeps it with the app's other files. The headers plugin gives it the
// frame's own CSP (vite/headers.ts), as the host does (README, "Hosting it"). ui-core frames an
// outside widget from it (the widgetFrame slot, src/shell-slots.ts); the app installs none yet.
import { FRAME_DOCUMENT, FRAME_FILE } from '@microquant/widget-sdk/frame-document.ts';
import type { Plugin, ResolvedConfig } from 'vite';

export { FRAME_FILE };

/** Serves the frame's document at <base>widget-frame.html in `vite dev`, and writes it to <outDir>/widget-frame.html in the build. */
export function widgetFrame(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'widget-frame',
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
