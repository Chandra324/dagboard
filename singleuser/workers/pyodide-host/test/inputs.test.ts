// What the assets are built from (build/inputs.ts), on files in a temporary folder: npm run
// su builds the assets again when the hash a build recorded differs from the inputs' now.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { builtHash, INPUTS, inputsHash, recordBuilt } from '../build/inputs.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'assets-inputs-'));
  mkdirSync(join(root, 'userlibs/examples/py/examples'), { recursive: true });
  writeFileSync(join(root, 'userlibs/examples/py/examples/db.py'), 'def query(): ...\n');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const hash = () => inputsHash(['userlibs/examples', 'singleuser/workers/pyodide-host/package.json'], root);

describe("the assets' inputs", () => {
  it('are the libraries and their release script, bridge-core, the package lists and the host', () => {
    expect(INPUTS).toEqual(expect.arrayContaining(['userlibs/py', 'userlibs/examples', 'userlibs/release/release.py', 'common/workers/py', 'singleuser/workers/pyodide-host/py']));
  });

  it("hash to another value when a library's file changes, is added or is renamed", () => {
    const before = hash();
    expect(hash()).toBe(before);
    writeFileSync(join(root, 'userlibs/examples/py/examples/db.py'), 'def query(sql): ...\n');
    const changed = hash();
    expect(changed).not.toBe(before);
    writeFileSync(join(root, 'userlibs/examples/py/examples/sqlite.py'), '');
    expect(hash()).not.toBe(changed);
    rmSync(join(root, 'userlibs/examples/py/examples/sqlite.py'));
    expect(hash()).toBe(changed);
  });

  it('leave out hidden folders and what builds and tools leave', () => {
    const before = hash();
    for (const folder of ['.venv', '__pycache__', 'build', 'dist', 'microquant_examples.egg-info']) {
      mkdirSync(join(root, 'userlibs/examples/py', folder), { recursive: true });
      writeFileSync(join(root, 'userlibs/examples/py', folder, 'file'), folder);
    }
    expect(hash()).toBe(before);
  });

  it('are recorded for each folder a build writes, and none before a build', () => {
    const record = join(root, '.build/built.json');
    expect(builtHash(join(root, 'dist'), record)).toBeUndefined();
    recordBuilt(join(root, 'dist'), 'a', record);
    recordBuilt(join(root, 'other'), 'b', record);
    expect(builtHash(join(root, 'dist'), record)).toBe('a');
    recordBuilt(join(root, 'dist'), 'c', record);
    expect([builtHash(join(root, 'dist'), record), builtHash(join(root, 'other'), record)]).toEqual(['c', 'b']);
  });
});
