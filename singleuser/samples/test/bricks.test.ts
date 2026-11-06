// The library bricks the samples name, against library files written in a temporary folder as a
// build of the Pyodide host's assets writes them: a brick they don't describe is named.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { libraryBricks, missingBricks } from '../src/bricks.ts';
import { SAMPLES } from '../src/index.ts';
import { readDagboard } from '../src/pack.ts';

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'libraries-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

// Library files that describe the bricks, by library
function writeLibraries(bricks: Record<string, string[]>) {
  writeFileSync(join(folder, 'index.json'), JSON.stringify(Object.keys(bricks)));
  for (const [name, paths] of Object.entries(bricks)) {
    writeFileSync(join(folder, `${name}.json`), JSON.stringify({ name, bricks: paths.map((path) => ({ path, info: {} })) }));
  }
}

const SQL = SAMPLES.find((sample) => sample.id === 'SQL on sample data')!;

// Every library brick the samples name, by library
const named = (): Record<string, string[]> => {
  const bricks: Record<string, string[]> = {};
  for (const brick of SAMPLES.flatMap((sample) => libraryBricks(readDagboard(sample)))) {
    const [, library, path] = /^_root\.lib\/([^/]+)\/(.+)$/.exec(brick)!;
    (bricks[library!] ??= []).push(path!);
  }
  return bricks;
};

describe("the samples' library bricks", () => {
  it("are those their dagboards' nodes name, once each", () => {
    expect(libraryBricks(readDagboard(SQL))).toEqual([
      '_root.lib/examples/db.sqlite.list_tables',
      '_root.lib/examples/db.sqlite.query',
      '_root.lib/examples/utils.df.convert_to_ts',
    ]);
  });

  it('are all there when the libraries describe them', () => {
    writeLibraries(named());
    expect(missingBricks(folder)).toEqual([]);
  });

  it("are named, with their sample, when a library doesn't describe them", () => {
    const bricks = named();
    bricks.examples = bricks.examples!.filter((path) => !path.startsWith('db.sqlite.'));
    writeLibraries(bricks);
    expect(missingBricks(folder)).toEqual([
      `"SQL on sample data" names _root.lib/examples/db.sqlite.list_tables, which the libraries in ${folder} don't describe`,
      `"SQL on sample data" names _root.lib/examples/db.sqlite.query, which the libraries in ${folder} don't describe`,
    ]);
  });
});
