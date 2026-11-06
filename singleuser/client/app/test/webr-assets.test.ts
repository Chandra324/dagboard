// The webR host's assets in the app: Vite's dev server serves a fixture folder at
// <base>webr/, the build copies it to webr/, and a folder with no assets makes the build warn and go on.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build, createServer, type Rollup } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WEBR_ASSETS, webrAssets } from '../vite/webr-assets.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'webr-assets-'));
  write('app/index.html', '<!doctype html><script type="module" src="./main.js"></script>');
  write('app/main.js', 'console.log("app");');
  write('assets/webr.json', '{"webr":"0.6.0"}');
  write('assets/bridge/run.R', 'handle <- function() 1');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

describe('the webR assets plugin', () => {
  it("is the host's dist folder by default", () => {
    expect(WEBR_ASSETS).toMatch(/singleuser\/workers\/webr-host\/dist$/);
  });

  it('serves the folder at <base>webr/ in dev', async () => {
    const server = await createServer({
      root: join(root, 'app'), base: '/app/', configFile: false, logLevel: 'silent', server: { port: 0, host: '127.0.0.1' },
      plugins: [webrAssets(join(root, 'assets'))],
    });
    await server.listen();
    try {
      const url = server.resolvedUrls!.local[0]!;
      expect(await (await fetch(`${url}webr/webr.json`)).json()).toEqual({ webr: '0.6.0' });
      const bridge = await fetch(`${url}webr/bridge/run.R`);
      expect(bridge.headers.get('content-type')).toBe('text/plain');
      expect((await fetch(`${url}webr/missing.js`)).status).toBe(404);
    } finally {
      await server.close();
    }
  });

  it('copies the folder into the build, under webr/, and warns without it', async () => {
    const outDir = join(root, 'dist');
    await build({ root: join(root, 'app'), configFile: false, logLevel: 'silent', plugins: [webrAssets(join(root, 'assets'))], build: { outDir } });
    expect(readFileSync(join(outDir, 'webr/bridge/run.R'), 'utf8')).toBe('handle <- function() 1');

    const warnings: string[] = [];
    await build({
      root: join(root, 'app'), configFile: false, logLevel: 'silent', plugins: [webrAssets(join(root, 'none'))],
      build: { outDir: join(root, 'without'), rollupOptions: { onwarn: (warning: Rollup.RollupLog) => void warnings.push(warning.message) } },
    });
    expect(warnings.join('\n')).toContain(`${join(root, 'none')} has no webR assets, so no R brick will run`);
    expect(existsSync(join(root, 'without', 'index.html'))).toBe(true);
    expect(existsSync(join(root, 'without', 'webr'))).toBe(false);
  });
});
