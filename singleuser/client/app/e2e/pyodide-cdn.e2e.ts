// A release built with PYODIDE_SOURCE=cdn, which takes Pyodide's own files from jsDelivr,
// against a fake jsDelivr that serves the files the release pins, with CORS and CORP as jsDelivr
// does, so the run needs no network: the page stays cross-origin isolated, a sample computes in
// Python, with Pyodide's files from the fake and none from the app's host, and a file that isn't the
// one pinned is refused with the error that says so. The other browser tests run on the release
// that global-setup.ts builds, which takes them from its own assets.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { CDN_URL, PINNED_FOLDERS } from '@microquant/pyodide-host/cdn';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { serveRelease, type ReleaseServer } from '../browser/serve.ts';
import { PYODIDE_ASSETS } from '../vite/pyodide-assets.ts';
import { APP, computed, expect, type FakeHosts, openSample, test } from './fixtures.ts';

const TYPES: Record<string, string> = { '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.whl': 'application/zip', '.zip': 'application/zip' };

let release: string;
let server: ReleaseServer;
let browser: Browser;

test.describe.configure({ mode: 'serial' });

// The fake's certificate is made for the test, and each context accepts it (fakeHosts), but in
// Chromium the app's Service Worker fetches with none of its context's options: it fetches
// Pyodide's files once the release is ready, such as tzdata for the first brick that imports
// pandas, so the browser accepts the certificate too
test.beforeAll(async ({ playwright, browserName }) => {
  browser = await playwright[browserName].launch(browserName === 'chromium' ? { args: ['--ignore-certificate-errors'] } : {});
});

test.beforeAll(async () => {
  test.setTimeout(600_000);
  release = mkdtempSync(join(tmpdir(), 'app-e2e-cdn-'));
  const built = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'build/release.ts', '--assets', PYODIDE_ASSETS, '--out', release, '--quality', '1'],
    { cwd: APP, stdio: 'inherit', env: { ...process.env, PYODIDE_SOURCE: 'cdn', PYODIDE_FALLBACK_URL: '' } },
  );
  expect(built.status, 'build/release.ts with PYODIDE_SOURCE=cdn').toBe(0);
  server = await serveRelease(release, {}, { url: CDN_URL });
});

test.afterAll(async () => {
  await browser?.close();
  await server?.close();
  rmSync(release, { recursive: true, force: true });
});

// A fake jsDelivr, which serves the pinned release's files under CDN_URL as jsDelivr does, `tampered`
// changed, and records what it's asked for, by name
async function fakeCdn(fakeHosts: FakeHosts, newContext: (options: object) => Promise<BrowserContext>, tampered?: string) {
  const asked: string[] = [];
  const options = await fakeHosts([new URL(CDN_URL).origin], (url) => {
    const name = url.href.startsWith(CDN_URL) ? url.href.slice(CDN_URL.length) : '';
    asked.push(name);
    const file = [PINNED_FOLDERS.core, PINNED_FOLDERS.packages].map((folder) => join(folder, name)).find((path) => name !== '' && !name.includes('/') && existsSync(path));
    if (file === undefined) {
      return { status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Not Found' };
    }
    const body = readFileSync(file);
    return {
      headers: { 'Content-Type': TYPES[extname(name)] ?? 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' },
      body: name === tampered ? Buffer.concat([body, Buffer.from('tampered')]) : body,
    };
  });
  const context = await newContext({ ...options, baseURL: server.url, timezoneId: 'America/New_York' });
  return { context, asked };
}

// Changes the sample's symbol, which Python recomputes every chart for
async function recompute(page: Page): Promise<void> {
  const symbol = page.getByRole('textbox', { name: 'Symbol' });
  await symbol.fill('ABC');
  await symbol.press('Enter');
}

test("takes Pyodide's files from jsDelivr, and none from the app's host, cross-origin isolated, and a sample computes", async ({ fakeHosts }) => {
  // Pyodide's first start from the fake, which takes WebKit over a minute and a half
  test.slow();
  const { context, asked } = await fakeCdn(fakeHosts, (options) => browser.newContext(options));
  const page = await context.newPage();
  await openSample(page, 'prices-and-indicators');
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  // The first compute done, so the change computes on its own rather than behind it
  await computed(page, 300_000);
  await recompute(page);
  await expect(page.getByRole('button', { name: 'Show ABC' })).toHaveCount(3);
  expect(asked).toEqual(expect.arrayContaining(['pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', expect.stringMatching(/^numpy-.*\.whl$/)]));
  const own = server.sent().map(({ path }) => path);
  expect(own).toEqual(expect.arrayContaining([expect.stringMatching(/^\/pyodide\/[0-9a-f]{16}\/pyodide-lock\.json$/), expect.stringMatching(/\/pyodide_host-.*\.whl$/)]));
  expect(own.filter((path) => /pyodide\.asm|python_stdlib|numpy-/.test(path))).toEqual([]);
  await context.close();
});

test("refuses a file from jsDelivr that isn't the one the release pins, and the failed brick says so", async ({ fakeHosts }) => {
  const { context, asked } = await fakeCdn(fakeHosts, (options) => browser.newContext(options), 'pyodide.asm.wasm');
  const page = await context.newPage();
  await openSample(page, 'prices-and-indicators');
  await recompute(page);
  // Each host's start fails, saying why, and the brick with it, whose run details give the error
  const details = page.locator('[data-tour="dagboard-error-details-button"]');
  await expect(details).toBeVisible({ timeout: 120_000 });
  await details.click();
  const panel = page.locator('[data-tour="dagboard-inspect-panel"] .mantine-Drawer-content');
  await expect(panel.locator('[data-tour="inspect-state"]')).toHaveAttribute('data-state', 'failed');
  await expect(panel).toContainText(
    `could not start Pyodide: could not fetch ${CDN_URL}pyodide.asm.wasm: ${CDN_URL}pyodide.asm.wasm isn't the file this release pins, so it won't run: its SHA-256 is `,
  );
  expect(asked).toContain('pyodide.asm.wasm');
  await expect(page.getByRole('button', { name: 'Show ABC' })).toHaveCount(0);
  await context.close();
});
