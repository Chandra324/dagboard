// The default library's releases that the app ships: src/library-releases.json is the copy
// of the release script's record that the last build made, and ends with the version of the
// libraries the assets hold: the Python ones, which src/packages.json lists, and the R ones.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIBRARY_RELEASES } from '../build/library-releases.ts';
import { releasedRLibraries } from '../build/library.ts';
import releases from '../src/library-releases.json' with { type: 'json' };
import packages from '../src/packages.json' with { type: 'json' };

describe("the library's releases", () => {
  it("are the release script's record, as the last build copied it", () => {
    expect(releases).toEqual(JSON.parse(readFileSync(LIBRARY_RELEASES, 'utf8')));
  });

  it('end with the version of the libraries the assets hold', () => {
    const newest = releases.releases.at(-1)!.version;
    const held = [...packages, ...releasedRLibraries()];
    expect(releases.libraries.map((name) => held.find((pkg) => pkg.name === name)?.version)).toEqual(releases.libraries.map(() => newest));
  });
});
