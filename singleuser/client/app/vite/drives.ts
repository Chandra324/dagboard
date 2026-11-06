// What the build tells the app about the cloud drives the workspace can be kept in,
// from its environment's APP_DRIVES, and the sign-in page each drive's sign-in sends the user back
// to. Unset, as for every release until the app is registered with each drive, the app offers no
// drive, and the build has no sign-in page. `fake` offers the three drives, each faked on the app's
// own origin, under fake-drives/<drive>/ (src/drives.ts), as the browser tests serve them, so the
// CSP names no more hosts. The real drives need the app's client IDs, and the drives'
// hosts in the CSP's connect-src and in the app's network policy.
//
// The sign-in page, drive-sign-in.html, is one file of the app's own, with its script inline and
// its own policy. The app's pages are cross-origin isolated, so the window a sign-in opens loses its
// opener once it goes to the drive: the page answers it on a BroadcastChannel, with the parameters
// the drive sent it back with, in the query or the fragment, takes them out of the address bar,
// and closes. A Vite plugin serves it in dev and writes it into the build, where the release lists
// it, and the headers plugin gives it its headers (vite/headers.ts).
import { DRIVE_SIGN_IN_CHANNEL, DRIVE_SIGN_IN_PAGE } from '@microquant/contracts/storage';
import type { Plugin, ResolvedConfig } from 'vite';

export { DRIVE_SIGN_IN_PAGE };

/** The drives a build offers: the fakes on the app's own origin. */
export type DriveMode = 'fake';

/** The drives that `env`'s APP_DRIVES names: none when it's unset or empty. It throws on any other value. */
export function driveMode(env: Readonly<Record<string, string | undefined>> = process.env): DriveMode | undefined {
  const mode = env.APP_DRIVES?.trim() || undefined;
  if (mode !== undefined && mode !== 'fake') {
    throw new Error(`APP_DRIVES must be fake, for the browser tests, or unset, until the app is registered with the drives: ${mode}`);
  }
  return mode;
}

/**
 * The sign-in page's script, inline in its document. It's a string rather than code, so its hash,
 * in the page's policy, is the same wherever it's read; test/drives.test.ts checks the hash.
 */
export const SIGN_IN_SCRIPT = `(() => {
  'use strict';
  // A code comes in the query, and a token in the fragment
  const answer = {};
  for (const params of [new URLSearchParams(location.search), new URLSearchParams(location.hash.slice(1))]) {
    params.forEach((value, name) => {
      answer[name] = value;
    });
  }
  history.replaceState(null, '', location.pathname);
  const channel = new BroadcastChannel(${JSON.stringify(DRIVE_SIGN_IN_CHANNEL)});
  channel.postMessage(answer);
  channel.close();
  window.close();
})();`;

/** SIGN_IN_SCRIPT's SHA-256, as CSP spells a hash source. */
export const SIGN_IN_SCRIPT_HASH = 'sha256-kGYt63EG6mWdWmlD7cmNHrHVPRRc2+EoddiUDMWPcPs=';

/** The sign-in page's document, which the app serves as DRIVE_SIGN_IN_PAGE with SIGN_IN_PAGE_HEADERS. */
export const SIGN_IN_DOCUMENT = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>dagboard.ai</title>
    <script>${SIGN_IN_SCRIPT}</script>
  </head>
  <body>
    <p>You can close this window, and go back to the app.</p>
  </body>
</html>
`;

/** The sign-in page's own headers, over the isolation headers the app's other files get: its policy, its script only and no frame. */
export const SIGN_IN_PAGE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': `default-src 'none'; script-src '${SIGN_IN_SCRIPT_HASH}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  'Referrer-Policy': 'no-referrer',
};

/** Serves the sign-in page at <base>drive-sign-in.html in `vite dev`, and writes it into the build. */
export const driveSignInPage = (): Plugin => signInPage(DRIVE_SIGN_IN_PAGE, 'drive-sign-in-page');

/**
 * Serves the sign-in page at <base>`page` in `vite dev`, and writes it into the build, as the plugin
 * `name`: the drives' page, or the git hosts' (vite/git-sign-in.ts), the same document.
 */
export function signInPage(page: string, name: string): Plugin {
  let config: ResolvedConfig;
  return {
    name,
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      const path = `${config.base}${page}`;
      server.middlewares.use((req, res, next) => {
        if (req.url === undefined || new URL(req.url, 'http://app').pathname !== path) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(SIGN_IN_DOCUMENT);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: page, source: SIGN_IN_DOCUMENT });
    },
  };
}
