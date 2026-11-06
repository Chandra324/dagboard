// The git hosts' one-click sign-ins a build offers: the variables that name them, GitHub's
// through the account service's exchange, the sign-ins the window gets, the app's config, and the
// sign-in page, the drives' document and headers under a second name, which only a build with a
// sign-in has, and GitLab's token endpoint in the page's connect-src.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gitSignIns } from '../src/git-sign-in.ts';
import { appConfig } from '../vite.config.ts';
import { accountSettings, FAKE_ACCOUNT } from '../vite/account.ts';
import { SIGN_IN_DOCUMENT } from '../vite/drives.ts';
import { GIT_SIGN_IN_PAGE, gitSignInPage, gitSignInSettings } from '../vite/git-sign-in.ts';
import { appHeaders, headers, pagePolicy } from '../vite/headers.ts';

const GITHUB = 'Iv23liRLFqoQfeAiY76z';
const GITLAB = '0c5e1cca414d3a4d66b5eb83581aaf1ec824f230253f7a72fd4856ac70dbbdcc';
const ACCOUNT = accountSettings({ APP_FIREBASE_API_KEY: 'AIzaSyA-fake-key-0123456789', APP_FIREBASE_PROJECT_ID: 'dagboard-test' })!;
const ENV = { APP_GITHUB_CLIENT_ID: GITHUB, APP_GITHUB_APP: 'dagboard-ai', APP_GITLAB_CLIENT_ID: GITLAB };

describe("the git hosts' one-click sign-ins a build offers", () => {
  it('are none unless the variables name them, GitHub’s with its app and the account service’s exchange', () => {
    expect(gitSignInSettings({}, ACCOUNT)).toBeUndefined();
    expect(gitSignInSettings(ENV, ACCOUNT)).toEqual({
      github: { clientId: GITHUB, app: 'dagboard-ai', exchange: 'https://api.dagboard.ai/v1/git/github/token' },
      gitlab: { clientId: GITLAB },
    });
    // GitLab's needs no server of ours
    expect(gitSignInSettings({ APP_GITLAB_CLIENT_ID: GITLAB }, undefined)).toEqual({ gitlab: { clientId: GITLAB } });
    // The browser tests' fake account service is on the app's own origin
    expect(gitSignInSettings({ APP_GITHUB_CLIENT_ID: GITHUB, APP_GITHUB_APP: 'dagboard-ai' }, FAKE_ACCOUNT)?.github?.exchange).toBe('/v1/git/github/token');
  });

  it('refuse an ID that isn’t the host’s kind, GitHub’s without its app, and GitHub’s without the account service', () => {
    expect(() => gitSignInSettings({ ...ENV, APP_GITHUB_CLIENT_ID: 'Ov23liAnOAuthApp' }, ACCOUNT)).toThrow(/APP_GITHUB_CLIENT_ID/);
    expect(() => gitSignInSettings({ APP_GITHUB_CLIENT_ID: GITHUB }, ACCOUNT)).toThrow(/APP_GITHUB_APP/);
    expect(() => gitSignInSettings({ APP_GITHUB_APP: 'dagboard-ai' }, ACCOUNT)).toThrow(/APP_GITHUB_CLIENT_ID/);
    expect(() => gitSignInSettings({ ...ENV, APP_GITHUB_APP: 'Not An App' }, ACCOUNT)).toThrow(/APP_GITHUB_APP/);
    expect(() => gitSignInSettings({ ...ENV, APP_GITLAB_CLIENT_ID: 'gitlab' }, ACCOUNT)).toThrow(/APP_GITLAB_CLIENT_ID/);
    expect(() => gitSignInSettings(ENV, undefined)).toThrow(/account service/);
  });

  it("give the window each host's sign-in, sent back to the app's git-sign-in.html, with GitLab's scopes and GitHub's installation page", () => {
    expect(gitSignIns('https://dagboard.ai/', null)).toBeUndefined();
    const redirect = 'https://dagboard.ai/git-sign-in.html';
    expect(gitSignIns('https://dagboard.ai/', gitSignInSettings(ENV, ACCOUNT)!)).toEqual({
      redirect,
      hosts: {
        'github.com': {
          clientId: GITHUB, authorize: 'https://github.com/login/oauth/authorize', token: 'https://api.dagboard.ai/v1/git/github/token', scope: '',
          install: 'https://github.com/apps/dagboard-ai/installations/new',
        },
        'gitlab.com': {
          clientId: GITLAB, authorize: 'https://gitlab.com/oauth/authorize', token: 'https://gitlab.com/oauth/token', scope: 'api',
          scopes: { read: 'read_api', write: 'api' }, refreshFields: { redirect_uri: redirect },
        },
      },
    });
    expect(gitSignIns('http://localhost:5173/', { gitlab: { clientId: GITLAB } })).toEqual({
      redirect: 'http://localhost:5173/git-sign-in.html', hosts: { 'gitlab.com': expect.objectContaining({ clientId: GITLAB }) },
    });
  });

  it("are in the app's config, with the sign-in page only when it offers one", () => {
    const offered = appConfig({ account: ACCOUNT, git: gitSignInSettings(ENV, ACCOUNT)! });
    expect(JSON.parse(offered.define!.__GIT_SIGN_IN__ as string)).toEqual(gitSignInSettings(ENV, ACCOUNT));
    expect((offered.plugins as Plugin[]).map(({ name }) => name)).toContain('git-sign-in-page');
    const none = appConfig({ account: ACCOUNT, git: undefined });
    expect(none.define!.__GIT_SIGN_IN__).toBe('null');
    expect((none.plugins as Plugin[]).map(({ name }) => name)).not.toContain('git-sign-in-page');
  });

  it("let the page call GitLab's token endpoint, and the exchange only as the account service", () => {
    const connect = (policy: string) => policy.split('; ').find((directive) => directive.startsWith('connect-src '))!.split(' ');
    expect(connect(pagePolicy())).toContain('https://gitlab.com/oauth/token');
    expect(connect(pagePolicy())).not.toContain('https://api.dagboard.ai');
    expect(connect(pagePolicy(undefined, {}, undefined, ACCOUNT))).toContain('https://api.dagboard.ai');
  });
});

describe("the git hosts' sign-in page", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'git-sign-in-'));
    mkdirSync(join(root, 'app'), { recursive: true });
    writeFileSync(join(root, 'app', 'index.html'), '<!doctype html><script type="module" src="./main.js"></script>');
    writeFileSync(join(root, 'app', 'main.js'), 'console.log("app");');
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("is the drives' page under its own name, with the drives' page's headers, which a build with a sign-in writes", async () => {
    expect(GIT_SIGN_IN_PAGE).toBe('git-sign-in.html');
    expect(appHeaders('/git-sign-in.html')).toEqual(appHeaders('/drive-sign-in.html'));
    const config = (plugins: Plugin[]) => ({ root: join(root, 'app'), base: '/', configFile: false as const, logLevel: 'silent' as const, plugins, build: { outDir: join(root, 'dist') } });
    await build(config([headers(), gitSignInPage()]));
    expect(readFileSync(join(root, 'dist', GIT_SIGN_IN_PAGE), 'utf8')).toBe(SIGN_IN_DOCUMENT);
    rmSync(join(root, 'dist'), { recursive: true });
    await build(config([headers()]));
    expect(existsSync(join(root, 'dist', GIT_SIGN_IN_PAGE))).toBe(false);
  });
});
