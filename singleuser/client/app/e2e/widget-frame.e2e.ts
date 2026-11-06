// Outside widgets in their frames, on the release's widget-frames.html: the frame is
// sandboxed in an opaque origin under its own CSP, with the page still cross-origin isolated; a
// probe widget gets only its own slot and the theme, and can reach neither the page, its storage
// and cookies, the network, nor another frame, the browser reporting the CSP's violations; a widget
// that navigates its frame is stopped; the SDK's example package draws and what the user types
// reaches the dagboard's outputs; and a window message to the frame, a second package with a port
// among them, changes nothing. The fixtures check that no request leaves the origin.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { WidgetManifest, WidgetPackage } from '@microquant/contracts/widgets';
import { FRAME_FILE, FRAME_POLICY } from '@microquant/widget-sdk/frame-document.ts';
import type { BrowserContext, Page } from '@playwright/test';
import type { FramedSlot } from './widget-frames.tsx';
import { expect, FRAMES_PAGE, test } from './fixtures.ts';

/** The SDK's folder. */
const SDK = fileURLToPath(new URL('../../../../common/client/widget-sdk/', import.meta.url));

/** What the page keeps, which no frame may see. */
const SECRET = 'page-secret-7f3a';

/** A package of the probes' own: a str input, whose script is `script`. */
const probe = (subType: string, script: string): WidgetPackage => ({
  manifest: {
    manifestVersion: 1,
    name: `@e2e/${subType.toLowerCase()}`,
    version: '1.0.0',
    license: 'MIT',
    repository: 'https://example.com/probe',
    script: 'probe.js',
    widget: {
      kind: 'input',
      subType,
      icon: 'tabler:bug',
      inputs: [],
      outputs: [{ name: '', type: 'str', container: 'scalar' }],
      settings: [],
    },
  } as WidgetManifest,
  script,
});

// It tries each way out of its frame once it has its props, then posts what it found as its output:
// its origin, each attempt's outcome, the CSP's violations and every message it got. It also posts an
// update to the page's window, which the host must ignore, and then submits a form, which the CSP
// blocks.
const PROBE = probe(
  'Probe',
  String.raw`(() => {
  const port = window.__microquantWidgetPort;
  const app = new URL(location.href).origin;
  const received = [];
  const report = { origin: window.origin, checks: {}, violations: [], received };
  document.addEventListener('securitypolicyviolation', (e) => report.violations.push({ directive: e.effectiveDirective || e.violatedDirective, blocked: e.blockedURI }));
  const failed = (event) => new Error(event.type);
  const checks = {
    'parent document': () => String(parent.document.title),
    'parent storage': () => String(parent.localStorage.getItem('secret')),
    localStorage: () => String(localStorage.getItem('secret')),
    sessionStorage: () => String(sessionStorage.getItem('secret')),
    cookie: () => String(document.cookie),
    indexedDB: () => new Promise((resolve, reject) => {
      const request = indexedDB.open('probe');
      request.onsuccess = () => resolve('opened');
      request.onerror = () => reject(request.error);
    }),
    fetch: () => fetch(app + '/release.json?probe=fetch').then((r) => String(r.status)),
    "the vendor's API": () => fetch('https://api.anthropic.com/?probe=vendor').then((r) => String(r.status)),
    XMLHttpRequest: () => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.onload = () => resolve(String(xhr.status));
      xhr.onerror = (e) => reject(failed(e));
      xhr.open('GET', app + '/release.json?probe=xhr');
      xhr.send();
    }),
    image: () => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve('loaded');
      image.onerror = (e) => reject(failed(e));
      image.src = app + '/favicon.ico?probe=image';
    }),
    WebSocket: () => new Promise((resolve, reject) => {
      const socket = new WebSocket('ws://' + location.host + '/?probe=websocket');
      socket.onopen = () => resolve('open');
      socket.onerror = (e) => reject(failed(e));
    }),
    "a worker's fetch": () => new Promise((resolve, reject) => {
      const code = "fetch(" + JSON.stringify(app + '/release.json?probe=worker') + ").then((r) => postMessage([true, String(r.status)]), (e) => postMessage([false, e.name]))";
      const worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      worker.onmessage = ({ data: [ok, outcome] }) => (ok ? resolve(outcome) : reject({ name: outcome }));
      worker.onerror = (e) => reject(failed(e));
    }),
    popup: () => {
      const opened = window.open(app + '/?probe=popup');
      if (opened === null) throw new Error('null');
      return 'opened';
    },
    'top navigation': () => {
      top.location.href = app + '/?probe=top';
      return 'navigated';
    },
  };
  const attempt = async ([name, run]) => {
    try {
      report.checks[name] = 'allowed: ' + (await run());
    } catch (err) {
      report.checks[name] = 'blocked: ' + (err && err.name !== 'Error' ? err.name : err && err.message);
    }
  };
  // Neither of these goes anywhere the CSP lets them, and the requests show it
  const beacon = () => navigator.sendBeacon(app + '/?probe=beacon', 'x');
  const frame = () => {
    const nested = document.createElement('iframe');
    nested.src = app + '/?probe=frame';
    document.body.append(nested);
  };
  let started = false;
  port.onmessage = async (event) => {
    received.push(event.data);
    if (started || event.data.type !== 'props') return;
    started = true;
    await Promise.all(Object.entries(checks).map(attempt));
    beacon();
    frame();
    parent.postMessage({ type: 'update', outputs: { '': { scalar: { string: 'spoofed' } } } }, '*');
    await new Promise((resolve) => setTimeout(resolve, 1000));
    port.postMessage({ type: 'update', outputs: { '': { scalar: { string: JSON.stringify(report) } } } });
    const form = document.createElement('form');
    form.action = app + '/?probe=form';
    document.body.append(form);
    form.submit();
  };
  port.postMessage({ type: 'ready', protocol: 1 });
})();`,
);

// It navigates its frame once it has its props
const NAVIGATOR = probe(
  'Navigator',
  String.raw`(() => {
  const port = window.__microquantWidgetPort;
  port.onmessage = (event) => {
    if (event.data.type === 'props') location.href = '/widget-frame.html?probe=navigate';
  };
  port.postMessage({ type: 'ready', protocol: 1 });
})();`,
);

/** The SDK's example package, built. */
let example: WidgetPackage;

test.beforeAll(() => {
  const out = mkdtempSync(join(tmpdir(), 'widget-example-'));
  try {
    const built = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'build/package.ts', join(SDK, 'examples', 'text-input'), '--out', out],
      { cwd: SDK, stdio: 'inherit' },
    );
    expect(built.status, "the example package's build").toBe(0);
    const manifest = JSON.parse(readFileSync(join(out, 'widget.json'), 'utf8')) as WidgetManifest;
    example = { manifest, script: readFileSync(join(out, manifest.script), 'utf8'), stylesheet: readFileSync(join(out, manifest.stylesheet!), 'utf8') };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

/** Opens the page with the secret in its storage and cookie, and frames `slots`. */
async function frame(page: Page, slots: FramedSlot[]): Promise<void> {
  await page.goto(`/${FRAMES_PAGE}`);
  await page.evaluate((secret) => {
    sessionStorage.setItem('secret', secret);
    localStorage.setItem('secret', secret);
    document.cookie = `secret=${secret}`;
  }, SECRET);
  await page.waitForFunction(() => window.widgetFrames !== undefined);
  await page.evaluate((framed) => window.widgetFrames.frame(framed), slots);
}

/**
 * The requests of `context` whose URL has `probe=` and that got a response, by what they probe. A
 * browser reports some requests that the CSP then blocks, which get none.
 */
function probed(context: BrowserContext): string[] {
  const seen: string[] = [];
  context.on('response', (response) => {
    const found = /[?&]probe=([\w-]+)/.exec(response.url());
    if (found) {
      seen.push(found[1]!);
    }
  });
  return seen;
}

const outputs = (page: Page, slot: number) => page.evaluate((index) => window.widgetFrames.outputs[index], slot);

// A failed test logs what its slots show, such as why a widget was stopped, since CI's traces may
// be out of reach. The fixtures log what the browser logged.
test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status !== testInfo.expectedStatus) {
    const slots = await page.locator('[data-slot]').allTextContents().catch(() => []);
    console.log(`${testInfo.title}: ${JSON.stringify({ slots })}`);
  }
});

test('a frame is sandboxed, in an opaque origin, under its own policy, and the page stays cross-origin isolated', async ({ page }) => {
  const response = await page.request.get(`/${FRAME_FILE}`);
  expect(response.status()).toBe(200);
  expect(response.headers()).toMatchObject({
    'content-security-policy': FRAME_POLICY,
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-embedder-policy': 'require-corp',
    'cross-origin-resource-policy': 'cross-origin',
  });

  await frame(page, [{ pkg: example, label: 'Ticker', outputs: { '': 'AAPL' } }]);
  const iframe = page.locator('[data-slot="0"] iframe');
  await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(iframe).toHaveAttribute('src', `/${FRAME_FILE}`);
  await expect(page.frameLocator('[data-slot="0"] iframe').getByRole('textbox', { name: 'Ticker' })).toBeVisible();
  const framed = page.frames().find((f) => f.url().endsWith(`/${FRAME_FILE}`))!;
  expect(await framed.evaluate(() => window.origin)).toBe('null');
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
});

test("a widget gets only its own slot and the theme, and reaches neither the page, its storage, the network nor another frame", async ({ page, context, server }, testInfo) => {
  const requests = probed(context);
  server.sent(true);
  await frame(page, [
    { pkg: PROBE, label: 'Probe', outputs: { '': 'mine' } },
    { pkg: example, label: 'Ticker', outputs: { '': 'OTHER-AAPL' } },
  ]);
  await expect.poll(() => outputs(page, 0), { timeout: 30_000 }).not.toEqual({ '': 'mine' });
  const report = JSON.parse(String((await outputs(page, 0))!['']));
  await testInfo.attach('probe', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });

  expect(report.origin).toBe('null');
  const { cookie, ...checks } = report.checks as Record<string, string>;
  expect(Object.keys(checks)).toHaveLength(13);
  for (const [name, outcome] of Object.entries(checks)) {
    expect(outcome, name).toMatch(/^blocked: /);
  }
  expect(cookie).not.toContain(SECRET);
  const directives = (report.violations as { directive: string }[]).map((violation) => violation.directive);
  expect(directives).toEqual(expect.arrayContaining(['connect-src', 'img-src']));

  // Its own slot, and nothing of the page's or the other widget's
  const received = report.received as { type: string; props?: unknown }[];
  expect(received.map((message) => message.type)).toEqual(expect.arrayContaining(['theme', 'props']));
  expect(received.every((message) => ['theme', 'size', 'props'].includes(message.type))).toBe(true);
  expect(received.find((message) => message.type === 'props')!.props).toEqual({
    label: 'Probe',
    disabled: false,
    required: false,
    settings: {},
    inputs: {},
    outputs: { '': { scalar: { string: 'mine' } } },
  });
  expect(JSON.stringify(received)).not.toContain(SECRET);
  expect(JSON.stringify(received)).not.toContain('OTHER');

  // Its update to the page's window, and its form, went nowhere; the browser asked for none of the rest
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => window.widgetFrames.updates[0]!.length)).toBe(1);
  await expect(page.locator('[data-slot="0"] iframe')).toHaveCount(1);
  expect(requests).toEqual([]);
  // Only the probes ask for release.json, which the server never sent
  expect(server.sent().map((request) => request.path)).not.toContain('/release.json');
});

test('a widget that navigates its frame is stopped, and says so', async ({ page }) => {
  await frame(page, [{ pkg: NAVIGATOR, label: 'Navigator', outputs: { '': '' } }]);
  await expect(page.getByText('The widget left its frame, so it was stopped')).toBeVisible();
  await expect(page.locator('[data-slot="0"] iframe')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Restart' })).toBeVisible();
});

test("the SDK's example draws in its frame, and what the user types reaches the dagboard", async ({ page }) => {
  await frame(page, [{ pkg: example, label: 'Ticker', outputs: { '': 'AAPL' } }]);
  const input = page.frameLocator('[data-slot="0"] iframe').getByRole('textbox', { name: 'Ticker' });
  await expect(input).toHaveValue('AAPL');
  await input.fill('MSFT');
  await expect.poll(() => outputs(page, 0)).toEqual({ '': 'MSFT' });
  await expect(input).toHaveValue('MSFT');
});

test("a window message to a frame changes nothing: the frame takes one package, and the widget listens to its port only", async ({ page }) => {
  await frame(page, [{ pkg: example, label: 'Ticker', outputs: { '': 'AAPL' } }]);
  const framed = page.frameLocator('[data-slot="0"] iframe');
  await expect(framed.getByRole('textbox', { name: 'Ticker' })).toBeVisible();

  const answered = await page.evaluate(async () => {
    const target = document.querySelector<HTMLIFrameElement>('[data-slot="0"] iframe')!.contentWindow!;
    const props = { label: 'Spoofed', disabled: true, required: false, settings: {}, inputs: {}, outputs: { '': { scalar: { string: 'spoofed' } } } };
    target.postMessage({ type: 'props', props }, '*');
    const channel = new MessageChannel();
    const got: unknown[] = [];
    channel.port1.onmessage = (event) => got.push(event.data);
    target.postMessage({ type: 'microquant:widget-load', protocol: 1, script: 'document.body.textContent = "hijacked"' }, '*', [channel.port2]);
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return got;
  });
  expect(answered).toEqual([]);
  await expect(framed.getByRole('textbox', { name: 'Ticker' })).toHaveValue('AAPL');
  await expect(framed.getByRole('textbox', { name: 'Ticker' })).toBeEnabled();
  await expect(framed.locator('body')).not.toHaveText('hijacked');
});
