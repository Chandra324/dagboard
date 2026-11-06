// What the build tells the app about subscribers' accounts: the Firebase project they
// sign in to, and the account service, from its environment's APP_FIREBASE_API_KEY,
// APP_FIREBASE_PROJECT_ID and APP_ACCOUNT_SERVICE. Firebase's web API key names the project and is
// public, as every Firebase web app's is. Unset, as in `vite dev`, the tests, CI and the browser
// tests, the app offers no sign-in, and the page's CSP names no more hosts. The app's
// network policy allows only Firebase Auth's hosts and api.dagboard.ai, so the build fails on an
// account service at any other host but the user's own machine. APP_ACCOUNT=fake builds the
// browser tests' fake in its place: Firebase Auth's emulator protocol and the account
// service, both on the app's own origin, which e2e/account.ts serves, so the CSP names no more hosts.
//
// Google's sign-in runs in a page of its own, account-sign-in.html, a second input of the build
// beside index.html, with its own headers: Firebase's redirect sign-in finishes through Google's
// script (gapi) and Firebase Hosting's /__/auth/ frame, which the app's cross-origin isolation and
// CSP block, so this page alone has no COEP, and lets in only those.
// The app's page reads the session that page leaves in Firebase's IndexedDB.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

export interface AccountSettings {
  /** The Firebase project's web API key, which is public. */
  apiKey: string;
  /** The Firebase project's id: its ID tokens' audience. */
  projectId: string;
  /** The account service's origin, such as https://api.dagboard.ai: none for the fake, which is on the app's origin. */
  service: string;
  /** Whether it's the browser tests' fake, which a browser offers only once a test asks it to (src/account/config.ts). */
  fake?: true;
}

/** The browser tests' fake account, which APP_ACCOUNT=fake builds. */
export const FAKE_ACCOUNT: AccountSettings = { apiKey: 'fake-api-key-for-the-browser-tests', projectId: 'fake-project', service: '', fake: true };

/** The account service's origin, when APP_ACCOUNT_SERVICE names none. */
export const DEFAULT_ACCOUNT_SERVICE = 'https://api.dagboard.ai';

/** Firebase Auth's hosts, which a signed-in subscriber's page calls: sign-in, and fresh ID tokens. */
export const FIREBASE_AUTH_ORIGINS = ['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com'] as const;

/** Google's script host, which Firebase's redirect sign-in loads gapi from: the sign-in page's only. */
const GAPI_ORIGIN = 'https://apis.google.com';

/** The sign-in page, under the base. */
export const ACCOUNT_SIGN_IN_PAGE = 'account-sign-in.html';

/** The sign-in page's input in the build, and its module. */
const ACCOUNT_SIGN_IN_INPUT = 'account-sign-in';

/**
 * The chunk that holds Firebase's SDK, under a name of its own, so the artifact scan allows Firebase
 * Auth's endpoints there and nowhere else (vite/artifact-scan.ts).
 */
export const FIREBASE_CHUNK = 'firebase-auth';

/** Firebase's packages' modules, which go in FIREBASE_CHUNK. */
const FIREBASE_MODULE = /[\\/]node_modules[\\/]@firebase[\\/]/;

const API_KEY = /^[A-Za-z0-9_-]{20,64}$/;
// Google Cloud's rule for a project id, which a Firebase project's id is
const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const LOCAL = new Set(['localhost', '127.0.0.1']);

/** The account service's origin that `text` names. It throws on a host the network rule doesn't allow. */
export function accountService(text: string): string {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(`APP_ACCOUNT_SERVICE isn't a URL: ${text}`);
  }
  const local = LOCAL.has(url.hostname);
  if ((url.protocol !== 'https:' && !local) || (!local && url.host !== 'api.dagboard.ai') || url.pathname !== '/' || url.search !== '' || url.hash !== '') {
    throw new Error(`APP_ACCOUNT_SERVICE must be https://api.dagboard.ai, the only account service the app's network policy allows, or a local origin: ${text}`);
  }
  return url.origin;
}

/** The settings in `env`, checked: none when neither Firebase variable is set, and the fake's for APP_ACCOUNT=fake. */
export function accountSettings(env: Readonly<Record<string, string | undefined>> = process.env): AccountSettings | undefined {
  const apiKey = env.APP_FIREBASE_API_KEY?.trim() || undefined;
  const projectId = env.APP_FIREBASE_PROJECT_ID?.trim() || undefined;
  const mode = env.APP_ACCOUNT?.trim() || undefined;
  if (mode !== undefined) {
    if (mode !== 'fake' || apiKey !== undefined || projectId !== undefined) {
      throw new Error("APP_ACCOUNT can only be fake, for the browser tests, without a Firebase project");
    }
    return FAKE_ACCOUNT;
  }
  if (apiKey === undefined && projectId === undefined) {
    return undefined;
  }
  if (apiKey === undefined || !API_KEY.test(apiKey)) {
    throw new Error('APP_FIREBASE_API_KEY must be the Firebase project\'s web API key, with APP_FIREBASE_PROJECT_ID');
  }
  if (projectId === undefined || !PROJECT_ID.test(projectId)) {
    throw new Error(`APP_FIREBASE_PROJECT_ID must be the Firebase project's id, with APP_FIREBASE_API_KEY: ${projectId ?? ''}`);
  }
  return { apiKey, projectId, service: accountService(env.APP_ACCOUNT_SERVICE?.trim() || DEFAULT_ACCOUNT_SERVICE) };
}

/** The origins the app's page's connect-src adds for `settings`: Firebase Auth's, and the account service. */
export function accountOrigins(settings?: AccountSettings): string[] {
  return settings === undefined || settings.fake ? [] : [...FIREBASE_AUTH_ORIGINS, settings.service];
}

/**
 * The sign-in page's headers, which replace the app's: COOP `same-origin` but no COEP, so the page
 * isn't cross-origin isolated, and a CSP that lets in only the app's own files, Google's gapi,
 * the /__/auth/ frame on the app's own host, and Firebase Auth's hosts, and, in a build that names
 * it, the account service, which OAuth's consent on the page calls.
 */
export function accountSignInHeaders(settings?: AccountSettings): Readonly<Record<string, string>> {
  const service = settings === undefined || settings.fake ? [] : [settings.service];
  return {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': [
      "default-src 'none'",
      `script-src 'self' ${GAPI_ORIGIN}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      ['connect-src', "'self'", ...FIREBASE_AUTH_ORIGINS, ...service].join(' '),
      "frame-src 'self'",
      "manifest-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  };
}

/** The sign-in page's headers in a build that names no account service. */
export const ACCOUNT_SIGN_IN_HEADERS = accountSignInHeaders();

/**
 * Builds the sign-in page, <root>/account-sign-in.html, beside the root's index.html, and puts
 * Firebase's SDK in FIREBASE_CHUNK. A root without the page builds its page alone.
 */
export function accountSignInPage(): Plugin {
  return {
    name: 'account-sign-in-page',
    apply: 'build',
    config({ root }) {
      const from = resolve(root ?? process.cwd());
      const page = join(from, ACCOUNT_SIGN_IN_PAGE);
      if (!existsSync(page)) {
        return undefined;
      }
      return {
        build: {
          rolldownOptions: {
            input: { index: join(from, 'index.html'), [ACCOUNT_SIGN_IN_INPUT]: page },
            output: { codeSplitting: { groups: [{ name: FIREBASE_CHUNK, test: FIREBASE_MODULE, priority: 1 }] } },
          },
        },
      };
    },
  };
}
