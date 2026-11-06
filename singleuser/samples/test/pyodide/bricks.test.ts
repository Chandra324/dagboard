// The library bricks the samples name are in the Pyodide host's assets that the snapshots compute
// on, so a sample that names a brick the libraries don't describe for the browser fails
// here, by name, before its snapshot does.

import { ASSETS } from '@microquant/monoserver/node';
import { describe, expect, it } from 'vitest';
import { missingBricks } from '../../src/bricks.ts';

describe("the samples' library bricks", () => {
  it("are in the assets' libraries", () => {
    expect(missingBricks(`${ASSETS}libraries`)).toEqual([]);
  });
});
