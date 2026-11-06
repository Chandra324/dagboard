// An R library of bricks: an R package, such as rexamples in userlibs/examples/r, whose bricks are
// files under inst/bricks/, each defining handle() with roxygen tags, and whose package code in R/
// they call. A host attaches the package code once per worker (RBridge.attachLibrary) and runs a
// brick's code as a temporary brick's. The app lists the bricks from the library's file, which
// libraryFile() writes when the app is built, so no webR loads to list them.

import type { JsonObject } from '@bufbuild/protobuf';
import { describeBrick } from './roxygen.ts';

export { describeBrick, parseType, splitType, UnreadableBrick } from './roxygen.ts';

/** An R library, as its folder holds it and a host loads it. */
export interface RLibrary {
  /** Its package's name, which the app calls it too, such as rexamples. */
  name: string;
  /** Its package's version, from its DESCRIPTION. */
  version: string;
  /**
   * The packages its bricks may load, as its DESCRIPTION's Depends and Imports name them, without R
   * itself, such as stats and survival: the webR host refuses a brick's load of any other package of
   * the managed R environment.
   */
  packages: string[];
  /** R/'s files, such as R/series.R, in the order R collates them. */
  sources: { path: string; text: string }[];
  /** Each brick's module path, its file's path under inst/bricks/ with dots, such as ts.stl, and its code. */
  bricks: { path: string; code: string }[];
}

/**
 * The library's file, as the monoserver reads a library's (registry/library.ts): its name, package,
 * distribution and version, its language, `r`, and each brick's FunctionInfo in protojson, its
 * metadata from describeBrick() and its code. Throws, naming the brick, where one can't be read.
 */
export function libraryFile(library: RLibrary): JsonObject {
  return {
    bricks: library.bricks.map(({ path, code }) => {
      let metadata: JsonObject;
      try {
        metadata = describeBrick(code);
      } catch (err) {
        throw new Error(`${library.name}'s brick ${path}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
      }
      return { info: { code, metadata }, path };
    }),
    distribution: library.name,
    language: 'r',
    name: library.name,
    package: library.name,
    version: library.version,
  };
}
