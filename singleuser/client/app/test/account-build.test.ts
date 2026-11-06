// What the build does for subscribers' accounts: the settings it reads from its environment,
// and the hosts it refuses; the app's page CSP, which names Firebase Auth's hosts and the account
// service only when the build offers sign-in; Google's sign-in page, with its own headers and no
// cross-origin isolation, and a CSP that lets in only gapi, the /__/auth/ frame and Firebase Auth;
// and the app's config, which defines the settings and builds the sign-in page. APP_ACCOUNT=fake
// builds the browser tests' fake, on the app's own origin.
import type { Plugin } from 'vite';
import { describe, expect, it } from 'vitest';
import { appConfig } from '../vite.config.ts';
import {
  ACCOUNT_SIGN_IN_HEADERS, ACCOUNT_SIGN_IN_PAGE, accountOrigins, accountSignInHeaders, accountService, accountSettings, DEFAULT_ACCOUNT_SERVICE, FAKE_ACCOUNT,
} from '../vite/account.ts';
import { appHeaders, ISOLATION, pagePolicy } from '../vite/headers.ts';
import { PRERENDER_SCRIPT_HASH } from '../vite/prerender-home.ts';

const KEY = 'AIzaSyA-fake-key-0123456789';
const ENV = { APP_FIREBASE_API_KEY: KEY, APP_FIREBASE_PROJECT_ID: 'dagboard-test' };

const directives = (policy: string) => Object.fromEntries(policy.split('; ').map((part) => [part.split(' ')[0], part.split(' ').slice(1)]));

describe('accountSettings', () => {
  it('reads the project and the service, with api.dagboard.ai by default, and none when neither is set', () => {
    expect(accountSettings({})).toBeUndefined();
    expect(accountSettings({ APP_FIREBASE_API_KEY: ' ', APP_FIREBASE_PROJECT_ID: '' })).toBeUndefined();
    expect(accountSettings(ENV)).toEqual({ apiKey: KEY, projectId: 'dagboard-test', service: DEFAULT_ACCOUNT_SERVICE });
    expect(accountSettings({ ...ENV, APP_ACCOUNT_SERVICE: 'http://localhost:8080' })?.service).toBe('http://localhost:8080');
  });

  it('needs both Firebase variables, and refuses values that are no key or project id', () => {
    expect(() => accountSettings({ APP_FIREBASE_API_KEY: KEY })).toThrow(/APP_FIREBASE_PROJECT_ID/);
    expect(() => accountSettings({ APP_FIREBASE_PROJECT_ID: 'dagboard-test' })).toThrow(/APP_FIREBASE_API_KEY/);
    expect(() => accountSettings({ ...ENV, APP_FIREBASE_API_KEY: 'a key' })).toThrow(/APP_FIREBASE_API_KEY/);
    expect(() => accountSettings({ ...ENV, APP_FIREBASE_PROJECT_ID: 'Dagboard_Test' })).toThrow(/APP_FIREBASE_PROJECT_ID/);
  });

  it("builds the browser tests' fake for APP_ACCOUNT=fake, on the app's own origin, and nothing else", () => {
    expect(accountSettings({ APP_ACCOUNT: 'fake' })).toEqual(FAKE_ACCOUNT);
    expect(FAKE_ACCOUNT).toMatchObject({ service: '', fake: true });
    expect(accountOrigins(FAKE_ACCOUNT)).toEqual([]);
    expect(() => accountSettings({ APP_ACCOUNT: 'real' })).toThrow(/APP_ACCOUNT/);
    expect(() => accountSettings({ ...ENV, APP_ACCOUNT: 'fake' })).toThrow(/APP_ACCOUNT/);
  });

  it('refuses an account service the network rule doesn\'t allow', () => {
    expect(accountService('https://api.dagboard.ai/')).toBe('https://api.dagboard.ai');
    for (const url of ['https://api.example.com', 'http://api.dagboard.ai', 'https://api.dagboard.ai/v1', 'https://evil.api.dagboard.ai', 'nope']) {
      expect(() => accountService(url), url).toThrow(/APP_ACCOUNT_SERVICE/);
    }
  });
});

describe("the app's page", () => {
  it("calls Firebase Auth and the account service only when the build offers sign-in", () => {
    const account = accountSettings(ENV)!;
    expect(accountOrigins()).toEqual([]);
    expect(directives(pagePolicy())['connect-src']).not.toContain('https://identitytoolkit.googleapis.com');
    const connect = directives(pagePolicy(undefined, {}, undefined, account))['connect-src'];
    expect(connect).toEqual(expect.arrayContaining(['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://api.dagboard.ai']));
    // Never Google's script or the /__/auth/ frame's helpers, which only the sign-in page loads; only
    // the inline script of the first visit's home
    const policy = directives(appHeaders('/', { account })['Content-Security-Policy']!);
    expect(policy['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'", PRERENDER_SCRIPT_HASH]);
    expect(appHeaders('/', { account })).toMatchObject(ISOLATION);
  });
});

describe("Google's sign-in page", () => {
  it('gets its own headers in place of the isolation, under the base', () => {
    for (const [path, base] of [[`/${ACCOUNT_SIGN_IN_PAGE}`, '/'], [`/app/${ACCOUNT_SIGN_IN_PAGE}`, '/app/']] as const) {
      const headers = appHeaders(path, { base, account: accountSettings(ENV)! });
      expect(headers).toEqual(accountSignInHeaders(accountSettings(ENV)));
      expect(headers['Cross-Origin-Embedder-Policy']).toBeUndefined();
      expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    }
    // Another page of the app keeps the isolation
    expect(appHeaders(`/x/${ACCOUNT_SIGN_IN_PAGE}`)).toMatchObject(ISOLATION);
  });

  it("lets in only the app's files, gapi, the /__/auth/ frame and Firebase Auth, and is framed by none", () => {
    const policy = directives(ACCOUNT_SIGN_IN_HEADERS['Content-Security-Policy']!);
    expect(policy['default-src']).toEqual(["'none'"]);
    expect(policy['script-src']).toEqual(["'self'", 'https://apis.google.com']);
    expect(policy['connect-src']).toEqual(["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com']);
    expect(policy['frame-src']).toEqual(["'self'"]);
    expect(policy['frame-ancestors']).toEqual(["'none'"]);
    expect(policy['form-action']).toEqual(["'none'"]);
  });

  it('calls the account service too, for OAuth’s consent, in a build that names it', () => {
    const connect = (headers: Readonly<Record<string, string>>) => directives(headers['Content-Security-Policy']!)['connect-src'];
    expect(connect(accountSignInHeaders(accountSettings(ENV)))).toEqual(["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://api.dagboard.ai']);
    // The fake's is on the app's own origin
    expect(connect(accountSignInHeaders(FAKE_ACCOUNT))).toEqual(connect(ACCOUNT_SIGN_IN_HEADERS));
  });
});

describe("the app's config", () => {
  it('defines the settings, or null, and builds the sign-in page beside index.html', () => {
    const offered = appConfig({ account: accountSettings(ENV)! });
    expect(JSON.parse(offered.define!.__ACCOUNT__ as string)).toEqual({ apiKey: KEY, projectId: 'dagboard-test', service: 'https://api.dagboard.ai' });
    expect((offered.plugins as Plugin[]).map(({ name }) => name)).toContain('account-sign-in-page');
    const none = appConfig({ account: undefined });
    expect(none.define!.__ACCOUNT__).toBe('null');
  });
});
