// The static servers of browser/serve.ts route as the README's "Hosting it" says: a file is
// itself, and every other path is one of the app's routes, which gets index.html, dots and all, but
// under assets/ and pyodide/, whose missing files are 404s. serveApp without the isolation headers
// still sends the frames' own. serveRelease serves the site's pages that a release holds as
// Firebase Hosting does, with the site's headers.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FRAME_POLICY as PYODIDE_FRAME_POLICY } from '@microquant/pyodide-host/frame-document';
import { FRAME_POLICY } from '@microquant/widget-sdk/frame-document.ts';
import { siteHeaders } from '../../../site/vite/headers.ts';
import { isRoute, serveApp, serveRelease, type Server } from '../browser/serve.ts';
import { appHeaders } from '../vite/headers.ts';

const PAGE = '<!doctype html><title>app</title>';
let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'serve-'));
  const write = (path: string, contents: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  write('index.html', PAGE);
  write('pyodide-frame.html', PAGE);
  write('widget-frame.html', PAGE);
  write('assets/index-0123abcd.js', 'export {};\n');
  write('pyodide/0123456789abcdef/pyodide-lock.json', '{}');
  write('docs/index.html', '<p>docs</p>');
  write('docs/bricks/index.html', '<p>bricks</p>');
  write('legal/privacy/index.html', '<p>privacy</p>');
  write('samples/index.html', '<p>gallery</p>');
  write('samples/stocks.zip', 'zip');
  write('site/site-0123abcd.css', 'main {}');
  write('release.json', JSON.stringify({ files: [{ path: 'index.html', immutable: false }, { path: 'assets/index-0123abcd.js', immutable: true }] }));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

/** The status and body that `server` answers `path` with. */
async function get(server: Server, path: string) {
  const response = await fetch(new URL(path, server.url));
  return { status: response.status, body: await response.text() };
}

describe('isRoute', () => {
  it('takes every path but those under assets/ and pyodide/', () => {
    expect(isRoute('/dagboards/Prices')).toBe(true);
    expect(isRoute('/microquant/brickutils/bricks/txt.uppercase')).toBe(true);
    expect(isRoute('/assets/missing.js')).toBe(false);
    expect(isRoute('/pyodide/0123456789abcdef/missing.whl')).toBe(false);
  });
});

describe.each([
  ['serveApp', () => serveApp(root, { headers: false })],
  ['serveRelease', () => serveRelease(root)],
])('%s', (_, start) => {
  let server: Server;
  beforeAll(async () => {
    server = await start();
  });
  afterAll(() => server.close());

  it("gives a route the app's page, one with a dot in its last part too", async () => {
    for (const path of ['/dagboards/Prices', '/microquant/brickutils/bricks/txt.uppercase', '/bricks/my.brick']) {
      expect(await get(server, path), path).toEqual({ status: 200, body: PAGE });
    }
  });

  it('serves a file as itself, and a missing one under assets/ or pyodide/ as a 404', async () => {
    expect(await get(server, '/assets/index-0123abcd.js')).toEqual({ status: 200, body: 'export {};\n' });
    expect(await get(server, '/pyodide/0123456789abcdef/pyodide-lock.json')).toEqual({ status: 200, body: '{}' });
    expect((await get(server, '/assets/missing.js')).status).toBe(404);
    expect((await get(server, '/pyodide/0123456789abcdef/missing.whl')).status).toBe(404);
  });
});

describe("serveRelease, for the site's pages", () => {
  let server: Server;
  beforeAll(async () => {
    server = await serveRelease(root);
  });
  afterAll(() => server.close());

  const answer = async (path: string) => {
    const response = await fetch(new URL(path, server.url), { redirect: 'manual' });
    return { response, body: await response.text() };
  };

  it("serves a page's folder its index.html with the site's headers, and its files under site/ as immutable", async () => {
    for (const [path, body] of [['/docs/', '<p>docs</p>'], ['/docs/bricks/', '<p>bricks</p>'], ['/legal/privacy/', '<p>privacy</p>'], ['/samples/', '<p>gallery</p>'], ['/samples/index.html', '<p>gallery</p>'], ['/site/site-0123abcd.css', 'main {}']]) {
      const { response, body: sent } = await answer(path!);
      expect([response.status, sent], path).toEqual([200, body]);
      for (const [name, value] of Object.entries(siteHeaders())) expect(response.headers.get(name), `${path}: ${name}`).toBe(value);
      expect(response.headers.get('Cross-Origin-Embedder-Policy'), path).toBeNull();
      expect(response.headers.get('Cache-Control'), path).toBe(path!.startsWith('/site/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  });

  it('redirects a folder without its `/` to it, with its query, and gives a missing path under the folders a 404', async () => {
    for (const path of ['/docs', '/docs/bricks', '/legal/privacy', '/samples']) {
      const { response } = await answer(`${path}?ref=x`);
      expect([response.status, response.headers.get('Location')], path).toEqual([301, `${path}/?ref=x`]);
    }
    for (const path of ['/docs/nowhere/', '/docs/nowhere', '/legal/', '/site/missing.css']) {
      expect((await answer(path)).response.status, path).toBe(404);
    }
  });

  it("keeps the app's routes and files beside them the app's", async () => {
    for (const path of ['/samples/stocks', '/samples/stocks.zip', '/docsx', '/dagboards/']) {
      const { response } = await answer(path);
      expect(response.status, path).toBe(200);
      expect(response.headers.get('Content-Security-Policy'), path).toBe(appHeaders(path)['Content-Security-Policy']);
    }
  });
});

describe("serveApp with the frames' headers only", () => {
  it("sends each frame's own headers with its file, and no other", async () => {
    const server = await serveApp(root, { headers: 'frames' });
    try {
      const headersOf = async (path: string) => {
        const response = await fetch(new URL(path, server.url));
        await response.arrayBuffer();
        return Object.fromEntries([...response.headers].filter(([name]) => name.startsWith('cross-origin-') || name === 'content-security-policy'));
      };
      expect(await headersOf('/pyodide-frame.html')).toEqual({ 'content-security-policy': PYODIDE_FRAME_POLICY, 'cross-origin-resource-policy': 'cross-origin' });
      expect(await headersOf('/widget-frame.html')).toEqual({ 'content-security-policy': FRAME_POLICY, 'cross-origin-resource-policy': 'cross-origin' });
      expect(await headersOf('/')).toEqual({});
      expect(await headersOf('/assets/index-0123abcd.js')).toEqual({});
    } finally {
      await server.close();
    }
  });
});
