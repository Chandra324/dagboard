// dist/sw.js: the Service Worker as one classic script, which serves a release as the module does.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { serviceWorkerScript } from '../build/bundle.ts';
import { Browser, fixture, text } from './browser.ts';

let browser: Browser;

beforeEach(() => {
  browser = new Browser({ script: serviceWorkerScript() });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  browser.dispose();
  vi.restoreAllMocks();
});

it('is a classic script with no imports, which precaches and serves a release', async () => {
  const script = serviceWorkerScript();
  expect(script).not.toMatch(/^\s*(import|export)\b/m);
  // So that nothing reads it as CommonJS, such as the boundary check
  expect(script).not.toMatch(/\brequire\(/);
  const release = fixture({ 'index.html': '<p>index</p>', 'assets/app-1111.js': { body: 'app', immutable: true } });
  browser.server.publish(release);
  await browser.register();
  browser.server.offline = true;
  const page = await browser.open('/dagboards/abc');
  expect(page.handled).toBe(true);
  expect(await text(page)).toBe('<p>index</p>');
  expect(await text(await browser.fetch('/assets/app-1111.js', { clientId: page.id }))).toBe('app');
  expect((await browser.ask(page.id)).running?.id).toBe(release.release.id);
});
