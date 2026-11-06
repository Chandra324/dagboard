// The hand-off page: one file of the app's own, handoff.html, with its script inline
// and its own headers, which a page of ours on another origin, the site, opens in a new tab to give
// the app a file. It was the dagboard.ai landing's prompt until the site merged into the app,
// and it stays for "Open in dagboard.ai" from the hosted connector's chat frame.
// The app's other pages are cross-origin isolated, so a window the site opened on them would lose
// its opener, and Safari gives a frame of the app on the site storage of its own, apart from the
// app's: this page alone keeps its opener, takes the file the site posts it, only from the site's
// origin, and keeps its bytes in the app origin's IndexedDB, the last file only, under a random id.
// It answers the id, and opens the app's /new with it and with the text the site gave its own
// fragment (src/handoff.ts). A file it doesn't take, it says why, and closes. Opened by no page, or
// given no file, it opens /new with the text.
//
// A Vite plugin serves it at <base>handoff.html in dev, and writes it into the build, where the
// release lists it. The headers plugin gives it its own headers (vite/headers.ts), as the host
// does (README, "Hosting it"). APP_SITE_URL names the site (vite.config.ts).
import {
  HANDOFF_DB, HANDOFF_GIVE, HANDOFF_KEPT, HANDOFF_PAGE_FILE, HANDOFF_PATH, HANDOFF_READY, HANDOFF_REFUSED, HANDOFF_STORE,
} from '@microquant/contracts/handoff';
import { MAX_FILE_BYTES } from '@microquant/contracts/code-import';
import type { Plugin, ResolvedConfig } from 'vite';

export { HANDOFF_PAGE_FILE };

/** The site, ending in `/`, whose page hands off to the app, when APP_SITE_URL names none: dagboard.ai's. */
export const DEFAULT_SITE_URL = 'https://dagboard.ai/';

/** How long the page waits for the site's file, in ms, before it opens the app with the text only. */
const PAGE_WAIT_MS = 10_000;

/** Where the script reads the site's origin, so its hash is the same for every site. */
const SITE_META = 'mq-site';

/**
 * The page's script, inline in its document. It's a string rather than code, so its hash, in the
 * page's policy, is the same wherever it's read; test/handoff-page.test.ts checks the hash.
 */
export const PAGE_SCRIPT = `(() => {
  'use strict';
  const site = document.querySelector('meta[name=${SITE_META}]').content;
  const STORE = ${JSON.stringify(HANDOFF_STORE)};
  const MAX_BYTES = ${MAX_FILE_BYTES};
  // The text and the provider the site gave, which /new gets, with the file's id once it's kept
  const handOff = new URLSearchParams(location.hash.slice(1));
  const open = () => location.replace(${JSON.stringify(HANDOFF_PATH)} + '#' + handOff);
  const done = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const keep = async (file) => {
    const bytes = await file.arrayBuffer();
    const opening = indexedDB.open(${JSON.stringify(HANDOFF_DB)}, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE, { keyPath: 'id' });
    const db = await done(opening);
    try {
      const id = crypto.randomUUID();
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      store.clear();
      store.put({ id, bytes, name: file.name, type: file.type, at: Date.now() });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      return id;
    } finally {
      db.close();
    }
  };
  const opener = window.opener;
  if (opener === null) {
    open();
    return;
  }
  const answer = (message) => opener.postMessage(message, site);
  const refuse = (reason) => {
    answer({ type: ${JSON.stringify(HANDOFF_REFUSED)}, reason });
    window.close();
  };
  // An opener that gives no file, or isn't the site, whose messages it never gets
  const waiting = setTimeout(open, ${PAGE_WAIT_MS});
  let given = false;
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (given || event.source !== opener || event.origin !== site || typeof data !== 'object' || data === null || data.type !== ${JSON.stringify(HANDOFF_GIVE)}) {
      return;
    }
    given = true;
    clearTimeout(waiting);
    const file = data.file;
    if (!(file instanceof File)) {
      refuse('The app takes a file.');
    } else if (file.size > MAX_BYTES) {
      refuse(file.name + ' is over the ' + MAX_BYTES / 1048576 + ' MB a file can be.');
    } else {
      keep(file).then(
        (id) => {
          answer({ type: ${JSON.stringify(HANDOFF_KEPT)}, id });
          handOff.set('file', id);
          open();
        },
        () => refuse("This browser didn't let the app keep the file."),
      );
    }
  });
  answer({ type: ${JSON.stringify(HANDOFF_READY)} });
})();`;

/** PAGE_SCRIPT's SHA-256, as CSP spells a hash source. */
export const PAGE_SCRIPT_HASH = 'sha256-kXVpcBpx+tBe7xOwNEUYYJxzzTzOpJxRLzoGIVmQtWE=';

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** The page's document, for the site at `site`, which the app serves as HANDOFF_PAGE_FILE with HANDOFF_PAGE_HEADERS. */
export const pageDocument = (site: string): string => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="${SITE_META}" content="${escape(new URL(site).origin)}" />
    <title>dagboard.ai</title>
    <script>${PAGE_SCRIPT}</script>
  </head>
  <body></body>
</html>
`;

/** The page's CSP: its script only, and no frame. */
const HANDOFF_PAGE_POLICY = `default-src 'none'; script-src '${PAGE_SCRIPT_HASH}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

/**
 * The page's own headers, over the isolation headers the app's other files get: its policy, and
 * a COOP of `unsafe-none`, so that it and the site that opened it keep each other until it opens
 * /new, whose COOP parts them.
 */
export const HANDOFF_PAGE_HEADERS: Readonly<Record<string, string>> = {
  'Cross-Origin-Opener-Policy': 'unsafe-none',
  'Content-Security-Policy': HANDOFF_PAGE_POLICY,
};

/** Serves the page's document at <base>handoff.html in `vite dev`, and writes it to <outDir>/handoff.html in the build. */
export function handOffPage({ site }: { site: string }): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'handoff-page',
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      const path = `${config.base}${HANDOFF_PAGE_FILE}`;
      server.middlewares.use((req, res, next) => {
        if (req.url === undefined || new URL(req.url, 'http://app').pathname !== path) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(pageDocument(site));
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: HANDOFF_PAGE_FILE, source: pageDocument(site) });
    },
  };
}
