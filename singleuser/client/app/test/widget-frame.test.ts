// The outside widgets' frame in the app: `vite dev` serves @microquant/widget-sdk's
// frame document at <base>widget-frame.html, the build writes it there, and both `vite dev` and
// `vite preview` send it with the frame's CSP and the isolation headers, with CORP `cross-origin`,
// which the app's own config does too.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FRAME_DOCUMENT, FRAME_POLICY } from '@microquant/widget-sdk/frame-document.ts';
import { build, createServer, preview, resolveConfig, type InlineConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { headers, ISOLATION, pagePolicy } from '../vite/headers.ts';
import { FRAME_FILE, widgetFrame } from '../vite/widget-frame.ts';

const APP = new URL('..', import.meta.url).pathname;

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'widget-frame-'));
  write('app/index.html', '<!doctype html><script type="module" src="./main.js"></script>');
  write('app/main.js', 'console.log("app");');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

const config = (): InlineConfig => ({
  root: join(root, 'app'),
  base: '/app/',
  configFile: false,
  logLevel: 'silent',
  plugins: [headers(), widgetFrame()],
  build: { outDir: join(root, 'dist') },
  server: { port: 0, host: '127.0.0.1' },
  preview: { port: 0, host: '127.0.0.1' },
});

/** The frame's response: its status, type, policy, isolation headers and body. */
async function frameAt(url: string) {
  const response = await fetch(url);
  return {
    status: response.status,
    type: response.headers.get('content-type'),
    csp: response.headers.get('content-security-policy'),
    isolation: Object.fromEntries(Object.keys(ISOLATION).map((name) => [name, response.headers.get(name)])),
    body: await response.text(),
  };
}

const FRAME = { status: 200, csp: FRAME_POLICY, isolation: { ...ISOLATION, 'Cross-Origin-Resource-Policy': 'cross-origin' }, body: FRAME_DOCUMENT };

describe('the widget frame plugin', () => {
  it('serves the frame document at <base>widget-frame.html in vite dev, with its own policy', async () => {
    expect(FRAME_FILE).toBe('widget-frame.html');
    const server = await createServer(config());
    await server.listen();
    try {
      const url = server.resolvedUrls!.local[0]!;
      expect(url).toMatch(/\/app\/$/);
      expect(await frameAt(`${url}widget-frame.html`)).toEqual({ ...FRAME, type: 'text/html; charset=utf-8' });
      // The page keeps the page's policy, with dev's nonce
      const page = (await fetch(url)).headers.get('content-security-policy');
      expect(page).toMatch(/^default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'sha256-[\w+/=]+' 'nonce-/);
    } finally {
      await server.close();
    }
  });

  it('writes it into the build, which vite preview serves with its own policy', async () => {
    await build(config());
    expect(readFileSync(join(root, 'dist', FRAME_FILE), 'utf8')).toBe(FRAME_DOCUMENT);
    const server = await preview(config());
    try {
      const url = server.resolvedUrls!.local[0]!;
      expect(await frameAt(`${url}widget-frame.html`)).toMatchObject(FRAME);
      expect((await fetch(url)).headers.get('content-security-policy')).toBe(pagePolicy());
    } finally {
      await server.close();
    }
  });

  it("is in the app's config", async () => {
    const app = await resolveConfig({ configFile: join(APP, 'vite.config.ts'), logLevel: 'silent' }, 'build');
    expect(app.plugins.map(({ name }) => name)).toContain('widget-frame');
  });
});
