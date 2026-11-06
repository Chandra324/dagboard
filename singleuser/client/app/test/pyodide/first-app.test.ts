// The first-app tutorial's library bricks are in the Pyodide host's assets that the app
// ships, so a brick that's renamed, or left out of the browser's, fails here, by name, rather than in
// the tutorial.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AVERAGE_BRICK, PRICES_BRICK, REAL_PRICES_BRICK } from '@microquant/ui-core/core/tips/first-app.ts';
import { describe, expect, it } from 'vitest';
import { PYODIDE_ASSETS } from '../../vite/pyodide-assets.ts';

/** The bricks that the library's file in the assets describes, by their paths. */
const described = (library: string): string[] =>
  (JSON.parse(readFileSync(join(PYODIDE_ASSETS, 'libraries', `${library}.json`), 'utf8')) as { bricks: { path: string }[] }).bricks.map(({ path }) => path);

describe("the first-app tutorial's bricks", () => {
  it("are the examples library's", () => {
    // With the feed of real prices that its end names, which the app runs in the browser
    expect(described('examples')).toEqual(expect.arrayContaining([PRICES_BRICK, AVERAGE_BRICK, REAL_PRICES_BRICK]));
  });
});
