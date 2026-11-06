// The hand-off page, kept for the hosted connector's chat frame: its script's
// hash is its policy's, `vite dev` serves handoff.html with its own headers, which let it keep its
// opener, the build writes it, and the app's config has it for the site APP_SITE_URL names.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, createServer, resolveConfig, type InlineConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SITE_URL, HANDOFF_PAGE_FILE, handOffPage, PAGE_SCRIPT, PAGE_SCRIPT_HASH, pageDocument } from '../vite/handoff-page.ts';
import { appHeaders, headers, ISOLATION } from '../vite/headers.ts';

const APP = new URL('..', import.meta.url).pathname;
const SITE = 'http://127.0.0.1:4310/';

describe('the hand-off page', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'handoff-page-'));
    mkdirSync(join(root, 'app'), { recursive: true });
    writeFileSync(join(root, 'app', 'index.html'), '<!doctype html><script type="module" src="./main.js"></script>');
    writeFileSync(join(root, 'app', 'main.js'), 'console.log("app");');
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const config = (): InlineConfig => ({
    root: join(root, 'app'),
    base: '/app/',
    configFile: false,
    logLevel: 'silent',
    plugins: [headers(), handOffPage({ site: SITE })],
    build: { outDir: join(root, 'dist') },
    server: { port: 0, host: '127.0.0.1' },
  });

  const POLICY = `default-src 'none'; script-src '${PAGE_SCRIPT_HASH}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

  it("runs only its own script, whose hash its policy names, and reads the site's origin from its document", () => {
    expect(HANDOFF_PAGE_FILE).toBe('handoff.html');
    expect(`sha256-${createHash('sha256').update(PAGE_SCRIPT).digest('base64')}`).toBe(PAGE_SCRIPT_HASH);
    const document = pageDocument(SITE);
    expect(document).toContain('<meta name="mq-site" content="http://127.0.0.1:4310" />');
    expect(document).toContain(`<script>${PAGE_SCRIPT}</script>`);
    // The site's origin isn't in the script, so the hash is the same for every site
    expect(PAGE_SCRIPT).not.toContain('127.0.0.1');
    expect(pageDocument(DEFAULT_SITE_URL)).toContain('content="https://dagboard.ai"');
  });

  it('gets its own headers, which keep its opener and let no page frame it, over the isolation headers', () => {
    expect(appHeaders('/handoff.html')).toEqual({
      ...ISOLATION,
      'Cross-Origin-Opener-Policy': 'unsafe-none',
      'Content-Security-Policy': POLICY,
    });
    // The app's other pages stay isolated, and lose their opener
    expect(appHeaders('/new')['Cross-Origin-Opener-Policy']).toBe('same-origin');
  });

  it('is served at <base>handoff.html in vite dev with its headers, and written into the build', async () => {
    const server = await createServer(config());
    await server.listen();
    try {
      const response = await fetch(new URL('/app/handoff.html', server.resolvedUrls!.local[0]!));
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(response.headers.get('content-security-policy')).toBe(POLICY);
      expect(response.headers.get('cross-origin-opener-policy')).toBe('unsafe-none');
      expect(await response.text()).toBe(pageDocument(SITE));
    } finally {
      await server.close();
    }
    await build(config());
    expect(readFileSync(join(root, 'dist', HANDOFF_PAGE_FILE), 'utf8')).toBe(pageDocument(SITE));
  });

  it("is in the app's config, for the site APP_SITE_URL names", async () => {
    vi.stubEnv('APP_SITE_URL', SITE);
    const app = await resolveConfig({ configFile: join(APP, 'vite.config.ts'), logLevel: 'silent' }, 'build');
    const plugin = app.plugins.find(({ name }) => name === 'handoff-page');
    expect(plugin).toBeDefined();
    // The page it writes names that site's origin
    const emitted: unknown[] = [];
    (plugin!.generateBundle as unknown as (this: { emitFile(file: unknown): void }) => void).call({ emitFile: (file) => emitted.push(file) });
    expect(emitted).toEqual([expect.objectContaining({ fileName: HANDOFF_PAGE_FILE, source: pageDocument(SITE) })]);
    vi.unstubAllEnvs();
  });
});
