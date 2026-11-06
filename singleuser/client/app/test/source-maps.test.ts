// The error reports' private source maps, over a fixture app with a lazy chunk and a
// worker: hidden maps, beside the build's folder and never in it, which the artifact scan passes;
// each of the page's scripts with its debug ID, in its first and last lines and in its map, whose
// lines move down one; a copy of each script beside its map; and the same IDs from the same code.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { build, type InlineConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { artifactScan } from '../vite/artifact-scan.ts';
import { debugId, debugIdLine, sourceMaps, sourceMapsDir } from '../vite/source-maps.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'source-maps-'));
  write('app/index.html', '<!doctype html><html><head></head><body><script type="module" src="/main.js"></script></body></html>');
  write('app/main.js', "new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });\nexport const later = () => import('./lazy.js');\nlater();\n");
  write('app/lazy.js', "export function lazy(x) {\n  if (x) throw new TypeError('lazy');\n  return x;\n}\n");
  write('app/worker.js', 'self.postMessage(1);\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

/** Every file under `dir`, by its path there. */
const filesIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .sort();

const config = (outDir: string, plugins: InlineConfig['plugins']): InlineConfig => ({
  root: join(root, 'app'),
  configFile: false,
  logLevel: 'silent',
  plugins,
  worker: { format: 'es' },
  build: { outDir: join(root, outDir), emptyOutDir: true },
});

describe('the source maps plugin', () => {
  it("writes hidden maps beside the build, never in it, which the artifact scan passes, with the page's scripts' debug IDs", async () => {
    await build(config('dist', [sourceMaps(), artifactScan()]));
    const dist = join(root, 'dist');
    const maps = sourceMapsDir(dist);
    expect(maps).toBe(join(root, 'dist-sourcemaps'));

    const shipped = filesIn(dist);
    const scripts = shipped.filter((file) => file.endsWith('.js'));
    expect(scripts.map((file) => file.replace(/-[\w-]+\.js$/, ''))).toEqual(['assets/index', 'assets/lazy', 'assets/worker']);
    expect(shipped.filter((file) => file.endsWith('.map'))).toEqual([]);
    for (const file of scripts) {
      expect(readFileSync(join(dist, file), 'utf8'), file).not.toContain('sourceMappingURL');
    }
    const page = scripts.filter((file) => !file.startsWith('assets/worker'));
    const worker = scripts.find((file) => file.startsWith('assets/worker'))!;
    // A copy of each of the page's scripts beside its map; the worker's map alone
    expect(filesIn(maps)).toEqual([...page.flatMap((file) => [file, `${file}.map`]), `${worker}.map`].sort());

    for (const file of page) {
      const code = readFileSync(join(dist, file), 'utf8');
      const lines = code.split('\n');
      const id = /"([0-9a-f-]{36})"/.exec(lines[0]!)?.[1];
      expect(id, file).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(lines[0]).toBe(debugIdLine(id!));
      expect(code.trimEnd().endsWith(`//# debugId=${id}`)).toBe(true);
      expect(readFileSync(join(maps, file), 'utf8')).toBe(code);
      const map = JSON.parse(readFileSync(join(maps, `${file}.map`), 'utf8')) as { debugId: string; debug_id: string; mappings: string; sourcesContent: string[] };
      expect(map).toMatchObject({ debugId: id, debug_id: id });
      expect(map.mappings.startsWith(';')).toBe(true);
    }
    const workerMap = JSON.parse(readFileSync(join(maps, `${worker}.map`), 'utf8')) as Record<string, unknown>;
    expect(workerMap.debugId).toBeUndefined();
  });

  it("moves each script's mappings down the one line its debug ID takes, and keeps the rest of the map", async () => {
    await build(config('plain', [{ name: 'hidden', config: () => ({ build: { sourcemap: 'hidden' } }) }]));
    await build(config('dist', [sourceMaps()]));
    const lazy = filesIn(join(root, 'plain')).find((file) => /^assets\/lazy-.*\.js\.map$/.test(file))!;
    const plain = JSON.parse(readFileSync(join(root, 'plain', lazy), 'utf8')) as Record<string, unknown>;
    const ours = JSON.parse(readFileSync(join(root, 'dist-sourcemaps', lazy), 'utf8')) as Record<string, unknown>;
    const id = debugId(readFileSync(join(root, 'plain', lazy.replace(/\.map$/, '')), 'utf8'));
    expect(ours).toEqual({ ...plain, mappings: `;${plain.mappings as string}`, debugId: id, debug_id: id });
  });

  it('gives the same IDs to a build of the same code, and starts each build with no maps but its own', async () => {
    await build(config('dist', [sourceMaps()]));
    const first = filesIn(join(root, 'dist-sourcemaps')).map((file) => [file, readFileSync(join(root, 'dist-sourcemaps', file), 'utf8')]);
    write('dist-sourcemaps/assets/stale.js.map', '{}');
    await build(config('dist', [sourceMaps()]));
    expect(existsSync(join(root, 'dist-sourcemaps/assets/stale.js.map'))).toBe(false);
    expect(filesIn(join(root, 'dist-sourcemaps')).map((file) => [file, readFileSync(join(root, 'dist-sourcemaps', file), 'utf8')])).toEqual(first);
  });
});
