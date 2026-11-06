// The cloud drives a build offers: APP_DRIVES's modes, the sign-in page, whose script's hash
// is its policy's and which `vite dev` serves and the build writes only with drives, and the fake
// drives' URLs on the app's own origin, for the window and the monoserver's worker.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DRIVE_SIGN_IN_CHANNEL } from '@microquant/contracts/storage';
import { build, createServer, resolveConfig, type InlineConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDriveRoots } from '../src/drive-apis.ts';
import { fakeDriveSignIns } from '../src/drives.ts';
import { DRIVE_SIGN_IN_PAGE, driveMode, driveSignInPage, SIGN_IN_DOCUMENT, SIGN_IN_SCRIPT, SIGN_IN_SCRIPT_HASH } from '../vite/drives.ts';
import { appHeaders, headers, ISOLATION } from '../vite/headers.ts';

const APP = new URL('..', import.meta.url).pathname;
const POLICY = `default-src 'none'; script-src '${SIGN_IN_SCRIPT_HASH}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

describe("the cloud drives a build offers", () => {
  afterEach(() => vi.unstubAllEnvs());

  it('are none unless APP_DRIVES names the fakes, which the browser tests serve, and nothing else', () => {
    expect(driveMode({})).toBeUndefined();
    expect(driveMode({ APP_DRIVES: ' ' })).toBeUndefined();
    expect(driveMode({ APP_DRIVES: 'fake' })).toBe('fake');
    expect(() => driveMode({ APP_DRIVES: 'google' })).toThrow(/APP_DRIVES must be fake/);
  });

  it("are in the app's config, with the sign-in page only when it offers them", async () => {
    const config = (env?: string) => {
      vi.stubEnv('APP_DRIVES', env ?? '');
      return resolveConfig({ configFile: join(APP, 'vite.config.ts'), logLevel: 'silent' }, 'build');
    };
    const none = await config();
    expect(none.define?.__DRIVES__).toBe('null');
    expect(none.plugins.map(({ name }) => name)).not.toContain('drive-sign-in-page');
    const fake = await config('fake');
    expect(fake.define?.__DRIVES__).toBe('"fake"');
    expect(fake.plugins.map(({ name }) => name)).toContain('drive-sign-in-page');
  });

  it('are faked on the app\'s own origin, under its base, with each drive\'s own paths and scopes', () => {
    const base = 'https://app.example/app/';
    expect(fakeDriveRoots(base)).toEqual({
      google: { api: 'https://app.example/app/fake-drives/google-drive/drive/v3', upload: 'https://app.example/app/fake-drives/google-drive/upload/drive/v3' },
      graph: 'https://app.example/app/fake-drives/onedrive/v1.0/me/drive',
      dropbox: { api: 'https://app.example/app/fake-drives/dropbox/2', content: 'https://app.example/app/fake-drives/dropbox/content/2' },
    });
    const signIns = fakeDriveSignIns(base);
    expect(signIns['google-drive']).toMatchObject({ authorize: 'https://app.example/app/fake-drives/google-drive/authorize', scope: 'https://www.googleapis.com/auth/drive.file' });
    expect(signIns['google-drive'].token).toBeUndefined();
    expect(signIns.onedrive).toMatchObject({ token: 'https://app.example/app/fake-drives/onedrive/token', scope: 'Files.ReadWrite.AppFolder offline_access' });
    expect(signIns.dropbox).toMatchObject({ token: 'https://app.example/app/fake-drives/dropbox/token', params: { token_access_type: 'offline' } });
    // Google's and Microsoft's sign-ins preselect the dagboard.ai session's account; Dropbox's takes no hint
    expect([signIns['google-drive'].hint, signIns.onedrive.hint, signIns.dropbox.hint]).toEqual(['login_hint', 'login_hint', undefined]);
  });
});

describe("the drives' sign-in page", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'drive-sign-in-'));
    mkdirSync(join(root, 'app'), { recursive: true });
    writeFileSync(join(root, 'app', 'index.html'), '<!doctype html><script type="module" src="./main.js"></script>');
    writeFileSync(join(root, 'app', 'main.js'), 'console.log("app");');
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const config = (plugins = [headers(), driveSignInPage()]): InlineConfig => ({
    root: join(root, 'app'),
    base: '/app/',
    configFile: false,
    logLevel: 'silent',
    plugins,
    build: { outDir: join(root, 'dist') },
    server: { port: 0, host: '127.0.0.1' },
  });

  it('runs only its own script, whose hash its policy names, which answers on the channel and closes', () => {
    expect(DRIVE_SIGN_IN_PAGE).toBe('drive-sign-in.html');
    expect(`sha256-${createHash('sha256').update(SIGN_IN_SCRIPT).digest('base64')}`).toBe(SIGN_IN_SCRIPT_HASH);
    expect(SIGN_IN_DOCUMENT).toContain(`<script>${SIGN_IN_SCRIPT}</script>`);
    expect(SIGN_IN_SCRIPT).toContain(`new BroadcastChannel(${JSON.stringify(DRIVE_SIGN_IN_CHANNEL)})`);
    expect(SIGN_IN_SCRIPT).toContain('window.close()');
  });

  it('gets its own policy over the isolation headers, and no referrer', () => {
    expect(appHeaders('/drive-sign-in.html')).toEqual({ ...ISOLATION, 'Content-Security-Policy': POLICY, 'Referrer-Policy': 'no-referrer' });
  });

  it('is served at <base>drive-sign-in.html in vite dev with its headers, and written into the build', async () => {
    const server = await createServer(config());
    await server.listen();
    try {
      const response = await fetch(new URL('/app/drive-sign-in.html?code=c&state=s', server.resolvedUrls!.local[0]!));
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(response.headers.get('content-security-policy')).toBe(POLICY);
      expect(await response.text()).toBe(SIGN_IN_DOCUMENT);
    } finally {
      await server.close();
    }
    await build(config());
    expect(readFileSync(join(root, 'dist', DRIVE_SIGN_IN_PAGE), 'utf8')).toBe(SIGN_IN_DOCUMENT);
    // A build that offers no drive has none
    rmSync(join(root, 'dist'), { recursive: true });
    await build(config([headers()]));
    expect(existsSync(join(root, 'dist', DRIVE_SIGN_IN_PAGE))).toBe(false);
  });
});
