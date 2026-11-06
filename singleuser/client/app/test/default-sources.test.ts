// The app's default sources, which APP_DEFAULT_SOURCES turns on: the switch, the archives the
// build makes from the libraries' folders as they are, the same bytes for the same files, their
// pins at the libraries' release tag and the archive's SHA-256, which the monoserver reads its
// samples at, the config's define and plugin only with the switch on, and the plugin, which
// serves each archive in dev and writes it into the build.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readArchive } from '@microquant/monoserver/sources';
import { SAMPLES } from '@microquant/samples';
import { unzipSync } from 'fflate';
import { build, createServer, resolveConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSourcePins } from '../src/default-sources.ts';
import {
  archiveOf, buildDefaultSources, defaultSources, defaultSourcesOn, readDefaultSources, treeFiles, treeLibraries, type DefaultSourcesBuild,
} from '../vite/default-sources.ts';

const APP = new URL('..', import.meta.url).pathname;
const encode = (text: string) => new TextEncoder().encode(text);

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'default-sources-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

/** Writes `files` under the root, by their paths from it. */
function write(files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

const PYPROJECT = (name: string, version: string) => `[project]\nname = "microquant-${name}"\nversion = "${version}"\n\n[tool.bricks]\nname = "${name}"\n`;

describe('the switch', () => {
  it('is off unless APP_DEFAULT_SOURCES is on, and refuses anything else', () => {
    expect(defaultSourcesOn({})).toBe(false);
    expect(defaultSourcesOn({ APP_DEFAULT_SOURCES: ' ' })).toBe(false);
    expect(defaultSourcesOn({ APP_DEFAULT_SOURCES: 'off' })).toBe(false);
    expect(defaultSourcesOn({ APP_DEFAULT_SOURCES: 'on' })).toBe(true);
    expect(() => defaultSourcesOn({ APP_DEFAULT_SOURCES: 'yes' })).toThrow(/APP_DEFAULT_SOURCES must be on, off or unset: yes/);
  });

  it("gives the app's config the pins and the plugin only when it's on", async () => {
    const config = (value: string) => {
      vi.stubEnv('APP_DEFAULT_SOURCES', value);
      return resolveConfig({ configFile: join(APP, 'vite.config.ts'), logLevel: 'silent' }, 'build');
    };
    const off = await config('');
    expect(off.define?.__DEFAULT_SOURCES__).toBe('null');
    expect(off.plugins.map(({ name }) => name)).not.toContain('default-sources');
    const on = await config('on');
    const pins = JSON.parse(on.define!.__DEFAULT_SOURCES__ as string) as { name: string; path: string }[];
    expect(pins.map(({ name }) => name)).toEqual(['brickutils', 'examples']);
    expect(pins.every(({ path }) => /^default-sources\/[a-z]+-[0-9a-f]{12}\.zip$/.test(path))).toBe(true);
    expect(on.plugins.map(({ name }) => name)).toContain('default-sources');
  });

  it("gives the monoserver's worker no pins where the build has none, as the tests' has", () => {
    expect(defaultSourcePins('https://app.example/')).toBeUndefined();
  });
});

describe("a default source's archive", () => {
  it("holds its folders' files by their paths from the libraries' root, without tools', caches' or builds' files", () => {
    write({
      'py/brickutils/pyproject.toml': PYPROJECT('brickutils', '1.4.3'), 'py/brickutils/brickutils/txt/upper.py': 'def handle(x): ...\n',
      'py/brickutils/brickutils/__pycache__/upper.cpython-314.pyc': '', 'py/brickutils/.venv/lib/x.py': '', 'py/brickutils/.vscode/settings.json': '{}',
      'py/brickutils/brickutils.egg-info/PKG-INFO': '', 'py/other/pyproject.toml': PYPROJECT('other', '1.4.3'),
    });
    const files = treeFiles(root, ['py/brickutils']);
    expect([...files.keys()]).toEqual(['py/brickutils/brickutils/txt/upper.py', 'py/brickutils/pyproject.toml']);
    expect(() => treeFiles(root, ['py/missing'])).toThrow(/a default source's folder, isn't there/);
  });

  it('is a zip with the same bytes for the same files, in path order', () => {
    const files = new Map([['b.txt', encode('b')], ['a/c.txt', encode('c')]]);
    const archive = archiveOf(files);
    expect(archiveOf(new Map([...files].reverse()))).toEqual(archive);
    expect(Object.keys(unzipSync(archive))).toEqual(['a/c.txt', 'b.txt']);
  });

  it("names the libraries its folders hold, Python's and R's, and their release's tag", () => {
    write({
      'py/brickutils/pyproject.toml': PYPROJECT('brickutils', '1.4.3'),
      'examples/py/pyproject.toml': PYPROJECT('examples', '1.4.3'), 'examples/r/DESCRIPTION': 'Package: rexamples\nVersion: 1.4.3\n',
      'dagboards/index.json': '{"samples": []}',
    });
    expect(treeLibraries(root, ['py/brickutils'])).toEqual({ libraries: ['brickutils'], ref: 'library/v1.4.3' });
    expect(treeLibraries(root, ['examples', 'dagboards'])).toEqual({ libraries: ['examples', 'rexamples'], ref: 'library/v1.4.3' });
    expect(() => treeLibraries(root, ['dagboards'])).toThrow(/hold no Python library/);
  });
});

describe('the default sources the build makes', () => {
  it("are default-sources.json's, from the libraries' folders, whose samples the monoserver reads from the archive", async () => {
    expect(readDefaultSources().archives).toEqual({ url: 'default-sources/', fetch: 'precache' });
    const built = buildDefaultSources();
    expect(built.fetch).toBe('precache');
    const [brickutils, examples] = built.sources;
    expect(brickutils!.define).toMatchObject({ name: 'brickutils', repo: 'github.com/micro-quant/brickutils', libraries: ['brickutils'] });
    expect(examples!.define).toMatchObject({ name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples', libraries: ['examples', 'rexamples'] });
    expect(examples!.define.ref).toMatch(/^library\/v\d+\.\d+\.\d+$/);
    expect(examples!.define.path).toBe(`default-sources/examples-${examples!.define.sha256.slice(0, 12)}.zip`);
    // The libraries' folders as they are
    const paths = Object.keys(unzipSync(examples!.bytes));
    expect(paths).toContain('examples/py/pyproject.toml');
    expect(paths).toContain('examples/r/DESCRIPTION');
    expect(paths).toContain('dagboards/index.json');
    expect(paths.filter((path) => path.includes('__pycache__') || path.split('/').some((part) => part.startsWith('.')))).toEqual([]);
    expect(Object.keys(unzipSync(brickutils!.bytes))).toContain('py/brickutils/pyproject.toml');
    // The same tree, the same archive
    expect(buildDefaultSources().sources[1]!.define.sha256).toBe(examples!.define.sha256);

    const read = await readArchive({ ...examples!.define, url: 'https://app.example/x.zip' }, async () => new Response(examples!.bytes as Uint8Array<ArrayBuffer>));
    expect(read.samples.map(({ id }) => id)).toEqual(SAMPLES.map(({ id }) => id));
  }, 60_000);

  it("refuses archives at another host's URL, and a published release's entry, until the build fetches them", () => {
    const file = join(root, 'default-sources.json');
    const entry = { name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples' };
    writeFileSync(file, JSON.stringify({ format: 'default-sources/1', archives: { url: 'https://cdn.example/', fetch: 'precache' }, sources: [] }));
    expect(() => buildDefaultSources(file, root)).toThrow(/serves them from the app's own hosting for now/);
    writeFileSync(file, JSON.stringify({ format: 'default-sources/1', archives: { url: 'default-sources/', fetch: 'first-use' }, sources: [{ ...entry, ref: 'library/v1.4.3', sha256: 'a'.repeat(64) }] }));
    expect(() => buildDefaultSources(file, root)).toThrow(/names a published release, library\/v1.4.3/);
  });
});

describe('the plugin', () => {
  const made = (): DefaultSourcesBuild => ({
    fetch: 'precache', folder: 'default-sources/',
    sources: [{ define: { name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples', ref: 'library/v1.4.3', sha256: 'ab'.repeat(32), libraries: ['examples'], path: 'default-sources/examples-abababababab.zip' }, bytes: encode('zip') }],
  });

  it('writes each archive into the build at its path', async () => {
    mkdirSync(join(root, 'app'));
    writeFileSync(join(root, 'app', 'index.html'), '<!doctype html><p>app</p>');
    await build({ root: join(root, 'app'), configFile: false, logLevel: 'silent', plugins: [defaultSources(made())], build: { outDir: join(root, 'dist') } });
    expect(readdirSync(join(root, 'dist', 'default-sources'))).toEqual(['examples-abababababab.zip']);
    expect(readFileSync(join(root, 'dist', 'default-sources', 'examples-abababababab.zip'), 'utf8')).toBe('zip');
  });

  it('serves each archive in dev under the base, and leaves other paths to the rest', async () => {
    mkdirSync(join(root, 'app'));
    writeFileSync(join(root, 'app', 'index.html'), '<!doctype html><p>app</p>');
    const server = await createServer({
      root: join(root, 'app'), base: '/app/', configFile: false, logLevel: 'silent', plugins: [defaultSources(made())], server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    try {
      const url = server.resolvedUrls!.local[0]!;
      const archive = await fetch(`${url}default-sources/examples-abababababab.zip`);
      expect(archive.headers.get('content-type')).toBe('application/zip');
      expect(await archive.text()).toBe('zip');
      expect((await fetch(`${url}default-sources/other-000000000000.zip`)).headers.get('content-type')).not.toBe('application/zip');
    } finally {
      await server.close();
    }
  });
});
