// The ids of the app's libraries' bricks, in their two forms. The stored form,
// `_root.lib/<library>/<module.path>`, is the root org's library bucket, and the brick's
// library is its environment there: the app keeps it in its stores, and format 1 and 2 bundles
// name a brick by it. The short form, `<library>/<module.path>`, is how a .dgb file refers to the
// brick, and how a source's brick is named in the app, `<namespace>/<module.path>`. A short id has
// the shape of a source's brick, so it names a library's brick only for a library the app has,
// whose name no source may take. Both forms name the same brick, and LibraryBrickForms maps
// either to the other, leaving every other id as it is.

import { LIBRARY_BUCKET, ROOT_ORG } from '../names.ts';

/** The org and bucket that a library brick's stored id starts with: `_root.lib`. */
export const LIBRARY_PREFIX = `${ROOT_ORG}.${LIBRARY_BUCKET}`;

/** A library's brick: its library's name, and its module path in the library. */
export interface LibraryBrickRef {
  /** The library's name in the app, such as `brickutils`: no `/` and no `.`. */
  library: string;
  /** The module path, such as `txt.uppercase`: no `/`. */
  path: string;
}

/** The libraries a form's mapping knows: a list of their names, or anything that says whether it has one, such as a Set or a Map. */
export type Libraries = Iterable<string> | { has(library: string): boolean };

/** Whether `name` can name a library in a brick's id: not empty, and with no `/` or `.`. */
const isLibraryName = (name: string): boolean => name !== '' && !name.includes('/') && !name.includes('.');

/** Whether `path` can be a module path in a brick's id: not empty, and with no `/`. */
const isModulePath = (path: string): boolean => path !== '' && !path.includes('/');

/** A library's prefix in its bricks' stored ids: `_root.lib/<library>`. */
export const storedLibraryPrefix = (library: string): string => `${LIBRARY_PREFIX}/${library}`;

/** A library brick's stored id, `_root.lib/<library>/<module.path>`. */
export const storedLibraryBrickId = ({ library, path }: LibraryBrickRef): string => `${storedLibraryPrefix(library)}/${path}`;

/**
 * The library and module path of a stored id, `_root.lib/<library>/<module.path>`, for any
 * library, or undefined for any other id, such as a runtime's, `_root.lib/pyodide`.
 */
export function storedLibraryBrick(id: string): LibraryBrickRef | undefined {
  const parts = id.split('/');
  if (parts.length !== 3 || parts[0] !== LIBRARY_PREFIX) return undefined;
  const [, library = '', path = ''] = parts;
  return isLibraryName(library) && isModulePath(path) ? { library, path } : undefined;
}

/** Whether `id` is a library brick's stored id, `_root.lib/<library>/<module.path>`. */
export const isStoredLibraryBrick = (id: string): boolean => storedLibraryBrick(id) !== undefined;

/** How the two forms of the ids of the bricks of some libraries map to each other. */
export interface LibraryBrickForms {
  /**
   * The library and module path of a library brick's id in either form, or undefined for any
   * other id. The stored form reads for any library, and the short form only for these libraries.
   */
  of(id: string): LibraryBrickRef | undefined;
  /** The stored id of a brick of these libraries in either form, `_root.lib/<library>/<module.path>`; any other id as it is. */
  stored(id: string): string;
  /** The short id of a brick of these libraries in either form, `<library>/<module.path>`; any other id as it is. */
  short(id: string): string;
}

/**
 * The forms of the ids of `libraries`' bricks: the stored form and the short form name the same
 * brick of a library given, and any other id stays as it is.
 * @param libraries the libraries' names, read once, or what says whether it has one, such as a Set or a Map, asked on each call
 */
export function libraryBrickForms(libraries: Libraries): LibraryBrickForms {
  const has = isLookup(libraries) ? (library: string) => libraries.has(library) : setOf(libraries);
  const shortBrick = (id: string): LibraryBrickRef | undefined => {
    const parts = id.split('/');
    if (parts.length !== 2) return undefined;
    const [library = '', path = ''] = parts;
    return isLibraryName(library) && isModulePath(path) && has(library) ? { library, path } : undefined;
  };
  const of = (id: string): LibraryBrickRef | undefined => storedLibraryBrick(id) ?? shortBrick(id);
  return {
    of,
    stored(id) {
      const brick = of(id);
      return brick === undefined || !has(brick.library) ? id : storedLibraryBrickId(brick);
    },
    short(id) {
      const brick = of(id);
      return brick === undefined || !has(brick.library) ? id : `${brick.library}/${brick.path}`;
    },
  };
}

// Whether `libraries` says itself whether it has a library, as a Set or a Map does
function isLookup(libraries: Libraries): libraries is { has(library: string): boolean } {
  return typeof (libraries as { has?: unknown }).has === 'function';
}

// A list's names, as a test of whether it has one
function setOf(libraries: Iterable<string>): (library: string) => boolean {
  const names = new Set(libraries);
  return (library) => names.has(library);
}
