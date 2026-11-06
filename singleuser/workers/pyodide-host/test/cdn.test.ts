// The assets of a release that takes Pyodide's own files from jsDelivr, over a stub of the
// assets, the npm package's core and bridge-core-pyodide's folder: the folder without Pyodide's own files, a lock
// that names its packages by their URLs with the release's SHA-256, and every external file with
// the size and SHA-256 of the files the repo pins.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Lockfile } from 'pyodide';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CDN_URL, cdnAssets, CORE_FILES } from '../build/cdn.ts';

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const NUMPY = 'numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl';
const NETWORKX = 'networkx-3.6-py3-none-any.whl';
const HOST = 'pyodide_host-0.1.0-py3-none-any.whl';

let dir: string;
const at = (...parts: string[]) => join(dir, ...parts);
const write = (path: string, body: string) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, body);
};

// The release's lock, as the npm package has it
const release: Lockfile = {
  info: { arch: 'wasm32', platform: 'emscripten_4_0_9', version: '314.0.7', python: '3.14.2' },
  packages: {
    numpy: { name: 'numpy', version: '2.4.6', file_name: NUMPY, install_dir: 'site', sha256: sha256('numpy'), package_type: 'package', imports: ['numpy'], depends: [] },
    networkx: { name: 'networkx', version: '3.6', file_name: NETWORKX, install_dir: 'site', sha256: sha256('networkx'), package_type: 'package', imports: ['networkx'], depends: ['matplotlib'] },
  },
} as unknown as Lockfile;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pyodide-cdn-'));
  for (const name of CORE_FILES) {
    write(at('core', name), `npm's ${name}`);
  }
  write(at('packages', NUMPY), 'numpy');
  write(at('packages', NETWORKX), 'networkx');
  // The assets: Pyodide's files repacked, the host's wheel, a library's file, and a lock with the overrides
  for (const name of [...CORE_FILES, NUMPY, NETWORKX]) {
    write(at('assets', name), `repacked ${name}`);
  }
  write(at('assets', HOST), 'host');
  write(at('assets', 'libraries', 'examples.json'), '{}');
  const lock = {
    info: release.info,
    packages: {
      numpy: { ...release.packages.numpy, sha256: sha256(`repacked ${NUMPY}`) },
      networkx: { ...release.packages.networkx, sha256: sha256(`repacked ${NETWORKX}`), depends: [] },
      'pyodide-host': { name: 'pyodide-host', version: '0.1.0', file_name: HOST, install_dir: 'site', sha256: sha256('host'), package_type: 'package', imports: [], depends: ['numpy'] },
    },
  };
  write(at('assets', 'pyodide-lock.json'), JSON.stringify(lock));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const options = () => ({ core: at('core'), packages: at('packages'), lock: release });

describe('cdnAssets', () => {
  it("names jsDelivr's copy of the pinned release, never latest", () => {
    expect(CDN_URL).toBe('https://cdn.jsdelivr.net/pyodide/v314.0.7/full/');
  });

  it("leaves out Pyodide's own files, and names its packages in the lock by their URLs, with the release's SHA-256", () => {
    cdnAssets(at('assets'), at('out'), options());
    expect((readdirSync(at('out'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(at('out').length + 1))).sort()).toEqual([HOST, 'libraries/examples.json', 'pyodide-lock.json'].sort());
    const lock = JSON.parse(readFileSync(at('out', 'pyodide-lock.json'), 'utf8')) as Lockfile;
    expect(lock.info).toEqual(release.info);
    expect(lock.packages.numpy).toEqual({ ...release.packages.numpy, file_name: `${CDN_URL}${NUMPY}` });
    // The assets' overrides stay
    expect(lock.packages.networkx).toEqual({ ...release.packages.networkx, file_name: `${CDN_URL}${NETWORKX}`, depends: [] });
    expect(lock.packages['pyodide-host']!.file_name).toBe(HOST);
    expect(lock.packages['pyodide-host']!.sha256).toBe(sha256('host'));
  });

  it('gives every external file, by name, with the size and SHA-256 of the files the repo pins', () => {
    const files = cdnAssets(at('assets'), at('out'), { ...options(), url: 'https://mirror.example.com/pyodide/' });
    const file = (name: string, body: string) => ({ name, url: `https://mirror.example.com/pyodide/${name}`, size: body.length, sha256: sha256(body) });
    expect(files).toEqual([
      file(NETWORKX, 'networkx'), file(NUMPY, 'numpy'), ...CORE_FILES.map((name) => file(name, `npm's ${name}`)),
    ].sort((a, b) => (a.name < b.name ? -1 : 1)));
  });

  it("refuses a package that isn't the release's, a missing one, and a folder that isn't an https URL ending in /", () => {
    write(at('packages', NUMPY), 'not numpy');
    expect(() => cdnAssets(at('assets'), at('out'), options())).toThrow(`isn't the release's ${NUMPY}`);
    rmSync(at('packages', NUMPY));
    expect(() => cdnAssets(at('assets'), at('out'), options())).toThrow('run npm run fetch --workspace @microquant/bridge-core-pyodide');
    for (const url of ['http://cdn.example.com/', 'https://cdn.example.com/pyodide']) {
      expect(() => cdnAssets(at('assets'), at('out'), { ...options(), url })).toThrow('must be an https URL ending in /');
    }
    expect(existsSync(at('assets', 'pyodide.asm.wasm'))).toBe(true);
  });
});
