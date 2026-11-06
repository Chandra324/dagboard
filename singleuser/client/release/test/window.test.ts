// The window's side: asking the Service Worker for its status, and hearing of new releases.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onReleaseReady, releaseStatus } from '../src/window.ts';
import { Browser, fixture } from './browser.ts';

let browser: Browser;

beforeEach(() => {
  browser = new Browser();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  browser.dispose();
  vi.restoreAllMocks();
});

// The window's navigator.serviceWorker.controller, posting to the Service Worker as `clientId`
const controllerOf = (clientId: string) => ({
  postMessage: (message: unknown, transfer: Transferable[]) => {
    void browser.post(clientId, message, transfer as MessagePort[]);
  },
});

it('asks which release the window runs and which is ready, and hears of a new one', async () => {
  const first = fixture({ 'index.html': 'first' });
  const second = fixture({ 'index.html': 'second' }, { build: 'next' });
  browser.server.publish(first);
  await browser.register();
  const page = await browser.open('/');
  const info = { id: first.release.id, build: 'test', schema: 2 };
  expect(await releaseStatus(controllerOf(page.id))).toEqual({ running: info, ready: info });

  const heard: unknown[] = [];
  const stop = onReleaseReady(browser.scope, (release) => heard.push(release));
  browser.server.publish(second);
  expect(await releaseStatus(controllerOf(page.id), { check: true })).toEqual({ running: info, ready: { id: second.release.id, build: 'next', schema: 2 } });
  await vi.waitFor(() => expect(heard).toEqual([{ id: second.release.id, build: 'next', schema: 2 }]));
  stop();
});
