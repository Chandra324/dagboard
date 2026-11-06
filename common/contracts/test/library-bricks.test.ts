// The two forms of a library brick's id (src/sources/library-bricks.ts): the stored form,
// `_root.lib/<library>/<module.path>`, and the short form, `<library>/<module.path>`, which
// name the same brick of a library the app has.

import { describe, expect, it } from 'vitest';
import { libraryReference } from '../src/dgb.ts';
import {
  isStoredLibraryBrick, LIBRARY_PREFIX, libraryBrickForms, storedLibraryBrick, storedLibraryBrickId, storedLibraryPrefix,
} from '../src/sources.ts';

const LIBRARIES = ['brickutils', 'examples', 'rexamples'];

describe('the stored form', () => {
  it('is the root org\'s library bucket, with the library as its environment', () => {
    expect(LIBRARY_PREFIX).toBe('_root.lib');
    expect(storedLibraryPrefix('brickutils')).toBe('_root.lib/brickutils');
    expect(storedLibraryBrickId({ library: 'brickutils', path: 'txt.uppercase' })).toBe('_root.lib/brickutils/txt.uppercase');
  });

  it('reads for any library', () => {
    expect(storedLibraryBrick('_root.lib/brickutils/txt.uppercase')).toEqual({ library: 'brickutils', path: 'txt.uppercase' });
    expect(storedLibraryBrick('_root.lib/other/math.sqrt')).toEqual({ library: 'other', path: 'math.sqrt' });
    expect(isStoredLibraryBrick('_root.lib/examples/stats.ols')).toBe(true);
  });

  it('is no other id: a runtime\'s, the workspace\'s, a source\'s, a git library\'s or another org\'s', () => {
    for (const id of [
      '_root.lib/pyodide', '_root.lib/r', '_private/double', 'workspace/double', 'brickutils/txt.uppercase', 'rates/fx.convert',
      'github.com/acme/rates@0123456789abcdef0123456789abcdef01234567/fx.convert', 'test.shared/examples/math.sqrt',
      '_root.lib/brickutils/txt/uppercase', '_root.lib//txt.uppercase', '_root.lib/brickutils/', '_root.lib/a.b/txt.uppercase', '',
    ]) {
      expect(storedLibraryBrick(id), id).toBeUndefined();
      expect(isStoredLibraryBrick(id), id).toBe(false);
    }
  });
});

describe('the forms of some libraries\' bricks', () => {
  const forms = libraryBrickForms(LIBRARIES);

  it('read the same brick from either form', () => {
    const brick = { library: 'brickutils', path: 'txt.uppercase' };
    expect(forms.of('_root.lib/brickutils/txt.uppercase')).toEqual(brick);
    expect(forms.of('brickutils/txt.uppercase')).toEqual(brick);
    expect(forms.of('rexamples/ts.stl')).toEqual({ library: 'rexamples', path: 'ts.stl' });
  });

  it('map each form to the other, and to itself', () => {
    const pairs = [['_root.lib/brickutils/txt.uppercase', 'brickutils/txt.uppercase'], ['_root.lib/examples/math.sqrt', 'examples/math.sqrt']] as const;
    for (const [stored, short] of pairs) {
      expect(forms.stored(stored)).toBe(stored);
      expect(forms.stored(short)).toBe(stored);
      expect(forms.short(stored)).toBe(short);
      expect(forms.short(short)).toBe(short);
    }
  });

  it('read the short form only for their libraries, which keeps a source\'s brick as it is', () => {
    expect(forms.of('rates/fx.convert')).toBeUndefined();
    expect(forms.stored('rates/fx.convert')).toBe('rates/fx.convert');
    expect(forms.short('rates/fx.convert')).toBe('rates/fx.convert');
  });

  it('read the stored form of any library, but map only their own', () => {
    expect(forms.of('_root.lib/other/math.sqrt')).toEqual({ library: 'other', path: 'math.sqrt' });
    expect(forms.short('_root.lib/other/math.sqrt')).toBe('_root.lib/other/math.sqrt');
  });

  it('leave every other id as it is', () => {
    for (const id of [
      '_root.lib/pyodide', '_private/double', 'workspace/double', 'double', 'brickutils/txt/uppercase', 'brickutils/',
      'github.com/acme/rates@0123456789abcdef0123456789abcdef01234567/fx.convert', 'test.shared/examples/math.sqrt',
      'mq.dagboard.Dagboard/_root/_private/Sales',
    ]) {
      expect(forms.of(id), id).toBeUndefined();
      expect(forms.stored(id), id).toBe(id);
      expect(forms.short(id), id).toBe(id);
    }
  });

  it('give as the short form a .dgb file\'s reference to the library\'s brick', () => {
    expect(libraryReference(forms.short('_root.lib/examples/math.sqrt'))).toEqual({ library: 'examples', path: 'math.sqrt' });
  });

  it('take a Set or a Map, which they ask on each call', () => {
    const names = new Set<string>();
    const fromSet = libraryBrickForms(names);
    expect(fromSet.stored('brickutils/txt.uppercase')).toBe('brickutils/txt.uppercase');
    names.add('brickutils');
    expect(fromSet.stored('brickutils/txt.uppercase')).toBe('_root.lib/brickutils/txt.uppercase');
    const fromMap = libraryBrickForms(new Map([['examples', 1]]));
    expect(fromMap.stored('examples/math.sqrt')).toBe('_root.lib/examples/math.sqrt');
    expect(fromMap.stored('brickutils/txt.uppercase')).toBe('brickutils/txt.uppercase');
  });

  it('with no libraries, map nothing', () => {
    const none = libraryBrickForms([]);
    expect(none.stored('brickutils/txt.uppercase')).toBe('brickutils/txt.uppercase');
    expect(none.short('_root.lib/brickutils/txt.uppercase')).toBe('_root.lib/brickutils/txt.uppercase');
    expect(none.of('_root.lib/brickutils/txt.uppercase')).toEqual({ library: 'brickutils', path: 'txt.uppercase' });
  });
});
