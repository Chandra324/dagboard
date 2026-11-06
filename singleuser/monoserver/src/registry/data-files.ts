// The workspace's data files a brick reads: those its code names in one string, as
// `data/<path>` or `./data/<path>`, the way code in the workspace's repo reads them, such
// as `pd.read_csv("data/sales/Orders.csv")`, and those a string it's given names, such as an
// input's value. A string that names a folder, such as `"data/sales"`, names every file in it.
// Paths that name no data file name nothing, so a brick that builds its paths, such as with an
// f-string, gets only those it names whole.

// A string literal, in single or double quotes, whose text is a path under data/: the path runs up
// to the quote that opened it, so it can hold the other quote, as "data/John's sales.csv" does
const LITERAL = /(["'])(?:\.\/)?data\/((?:(?!\1)[^\\\r\n])+)\1/g;
// A value that is a path under data/
const VALUE = /^(?:\.\/)?data\/(.+)$/;

/** The paths that the string literals in `text`, such as a brick's code or JSON, name under `data/`, such as `sales/Orders.csv`. */
export function dataPathsIn(text: string): string[] {
  return [...text.matchAll(LITERAL)].map((match) => folderless(match[2])).filter((path) => path !== undefined);
}

/**
 * The path a string names under `data/`, or undefined when it names none. The string is read as
 * the bricks read a path: without the spaces at either end, and with `\\` as `/`, so a path typed
 * with a trailing space, or Windows' separator, names the file the brick then opens.
 */
export function dataPathOf(value: string): string | undefined {
  const match = VALUE.exec(value.trim().replaceAll('\\', '/'));
  return match === null ? undefined : folderless(match[1]);
}

/** Of the workspace's data files' paths, those named: each named path, and each path under a named folder. */
export function namedDataFiles(named: ReadonlySet<string>, paths: readonly string[]): string[] {
  if (named.size === 0) {
    return [];
  }
  return paths.filter((path) => {
    if (named.has(path)) {
      return true;
    }
    for (let slash = path.lastIndexOf('/'); slash > 0; slash = path.lastIndexOf('/', slash - 1)) {
      if (named.has(path.slice(0, slash))) {
        return true;
      }
    }
    return false;
  });
}

// A path without the slash that ends a folder's name, or undefined for one with `.`, `..` or empty parts
function folderless(path: string): string | undefined {
  const trimmed = path.endsWith('/') ? path.slice(0, -1) : path;
  return trimmed.split('/').some((part) => part === '' || part === '.' || part === '..') ? undefined : trimmed;
}
