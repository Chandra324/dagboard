// The harness's server: the frame's document with the frame's policy, the package's files and
// nothing outside its folder, on a page that is cross-origin isolated.
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FRAME_DOCUMENT, FRAME_FILE, FRAME_POLICY } from '../src/frame-document.ts';
import { type Harness, serveHarness } from '../harness/serve.ts';

const EXAMPLE = fileURLToPath(new URL('../examples/text-input', import.meta.url));

describe('the harness', () => {
  let harness: Harness;
  beforeAll(async () => {
    harness = await serveHarness(EXAMPLE, 0);
  }, 30_000);
  afterAll(() => harness.close());

  it("serves the frame's document with the frame's headers, as the app does", async () => {
    const response = await fetch(new URL(FRAME_FILE, harness.url));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toBe(FRAME_POLICY);
    expect(response.headers.get('cross-origin-embedder-policy')).toBe('require-corp');
    expect(response.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    expect(await response.text()).toBe(FRAME_DOCUMENT);
  });

  it("serves the package's files, and nothing outside its folder", async () => {
    const manifest = await fetch(new URL('package/widget.json', harness.url));
    expect(manifest.status).toBe(200);
    expect(((await manifest.json()) as { name: string }).name).toBe('@microquant/example-text-input');
    expect((await fetch(new URL('package/widget.css', harness.url))).headers.get('content-type')).toMatch(/^text\/css/);
    expect((await fetch(new URL('package/..%2F..%2Fpackage.json', harness.url))).status).toBe(404);
    expect((await fetch(new URL('package/nothing.js', harness.url))).status).toBe(404);
  });

  it('serves its page cross-origin isolated, under a CSP', async () => {
    const page = await fetch(harness.url);
    expect(page.status).toBe(200);
    expect(page.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(page.headers.get('content-security-policy')).toMatch(/^default-src 'self'; script-src 'self';/);
    expect(await page.text()).toContain('Widget harness');
  });
});
