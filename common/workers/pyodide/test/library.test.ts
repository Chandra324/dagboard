import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { analyticsPackages, blockFetch, parseArgs, pythonFiles, sdistsFor } from '../src/library.ts';

describe('parseArgs', () => {
  it('reads the folder, the python and the pytest options, with paths from where npm ran', () => {
    expect(parseArgs(['.', '--python', '.venv/bin/python', '-k', 'feeds'], '/repo/userlibs/py/lib')).toEqual({
      folder: '/repo/userlibs/py/lib', python: '/repo/userlibs/py/lib/.venv/bin/python', pytest: ['-k', 'feeds'],
    });
    expect(parseArgs(['--python', 'python3', '/abs/lib'], '/elsewhere')).toEqual({ folder: '/abs/lib', python: 'python3', pytest: [] });
  });

  it('needs a folder and a python', () => {
    expect(() => parseArgs(['.'], '/')).toThrow('Usage:');
    expect(() => parseArgs(['--python', 'python3'], '/')).toThrow('Usage:');
    expect(() => parseArgs(['-q', '--python', 'python3'], '/')).toThrow('Usage:');
  });
});

describe('sdistsFor', () => {
  const sdists = [
    { name: 'ta', version: '0.11.0', sha256: 'a' },
    { name: 'other', version: '1', sha256: 'b' },
  ];

  it("takes the sdists that the library's dependencies name for Pyodide", () => {
    const pyproject = `[project]\ndependencies = ["TA>=0.11.0", "other; sys_platform != 'emscripten'", "numpy"]\n`;
    expect(sdistsFor(pyproject, sdists)).toEqual([sdists[0]]);
    expect(sdistsFor('[project]\ndependencies = []\n', sdists)).toEqual([]);
  });
});

describe('pythonFiles', () => {
  it("lists the library's modules and tests, outside hidden folders and builds", () => {
    const folder = mkdtempSync(join(tmpdir(), 'library-files-'));
    try {
      for (const path of ['lib/ml/cluster.py', 'lib/__init__.py', 'tests/test_ml.py', 'lib/ml/data.csv', '.venv/lib/site.py',
        'build/lib/ml/cluster.py', 'lib/__pycache__/cluster.py', 'node_modules/x/setup.py']) {
        mkdirSync(join(folder, path, '..'), { recursive: true });
        writeFileSync(join(folder, path), '');
      }
      expect(pythonFiles(folder)).toEqual(['lib/__init__.py', 'lib/ml/cluster.py', 'tests/test_ml.py'].map((path) => join(folder, path)));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('analyticsPackages', () => {
  it('names the analytics packages whose modules the library imports, by their names in the lock', () => {
    expect(analyticsPackages(['numpy', 'pandas', 'sklearn', 'examples'])).toEqual(['scikit-learn']);
    expect(analyticsPackages(['statsmodels', 'sklearn'])).toEqual(['scikit-learn', 'statsmodels']);
    expect(analyticsPackages(['scipy', 'duckdb'])).toEqual([]);
  });
});

describe('blockFetch', () => {
  const fetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = fetch;
  });

  it("makes Node's fetch fail at once, naming the URL", async () => {
    blockFetch();
    await expect(globalThis.fetch('https://api.example.com/v1/rates?base=EUR')).rejects.toThrow(
      'The Pyodide run is offline: fetch https://api.example.com/v1/rates?base=EUR',
    );
    await expect(globalThis.fetch(new Request('https://example.com/data.csv'))).rejects.toThrow('fetch https://example.com/data.csv');
  });
});
