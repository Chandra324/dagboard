// The sources' namespaces (src/sources.ts): a published source's canonical URI, a local
// source's name and the default one from its library, and the source of a brick's id.

import { describe, expect, it } from 'vitest';
import { hostedRepo } from '../src/bundles.ts';
import {
  compareLibraryVersions, isLocalName, isPublishedNamespace, libraryTagVersion, localNameFor, localNameProblem, parseLibraryVersion, parseVersionTag,
  publishedNamespace, sourceBrickId, sourceOfBrick,
} from '../src/sources.ts';

const LIBRARIES = ['brickutils', 'examples'];

describe('local names', () => {
  it('are lower-case letters, digits and -, starting with a letter or a digit', () => {
    for (const name of ['rates', 'fx-2', '2024-models', 'a']) {
      expect(isLocalName(name), name).toBe(true);
    }
    for (const name of ['', 'Rates', '-rates', 'my_lib', 'fx.rates', 'a/b', 'x'.repeat(65)]) {
      expect(isLocalName(name), name).toBe(false);
    }
  });

  it("can't be the browser's, an app library's, an app page's or another source's", () => {
    expect(localNameProblem('rates', ['models'], LIBRARIES)).toBeUndefined();
    expect(localNameProblem('workspace', [], LIBRARIES)).toBe("workspace is the browser workspace's name");
    expect(localNameProblem('examples', [], LIBRARIES)).toBe("examples is one of the app's libraries");
    expect(localNameProblem('models', ['models'], LIBRARIES)).toBe('another source is called models');
    // Its pages are /<name>/dagboards/<id>, which the app's own would take
    expect(localNameProblem('samples', [], LIBRARIES)).toBe("samples names one of the app's pages");
    expect(localNameProblem('bricks', [], LIBRARIES)).toBe("bricks names one of the app's pages");
    // The release's folders, which its host serves without the app's page
    for (const name of ['assets', 'mcp-app', 'pyodide', 'site']) {
      expect(localNameProblem(name, [], LIBRARIES), name).toBe(`${name} names one of the app's pages`);
    }
    expect(localNameProblem('My Lib', [], LIBRARIES)).toMatch(/isn't a source's name/);
  });

  it("default to the library's name, made unique in the workspace", () => {
    expect(localNameFor('rates', [], LIBRARIES)).toBe('rates');
    expect(localNameFor('My_Rates', [], LIBRARIES)).toBe('my-rates');
    expect(localNameFor('rates', ['rates', 'rates-2'], LIBRARIES)).toBe('rates-3');
    expect(localNameFor('workspace', [], LIBRARIES)).toBe('workspace-2');
    expect(localNameFor('examples', [], LIBRARIES)).toBe('examples-2');
    expect(localNameFor('functions', [], LIBRARIES)).toBe('functions-2');
    expect(localNameFor('Site', [], LIBRARIES)).toBe('site-2');
    expect(localNameFor('__', [], LIBRARIES)).toBe('source');
    expect(localNameFor('x'.repeat(80), [], LIBRARIES)).toHaveLength(60);
  });
});

describe('published namespaces', () => {
  it("are a public repo's canonical URI, in lower case", () => {
    expect(publishedNamespace(hostedRepo('https://github.com/Acme/Rates.git')!)).toBe('github.com/acme/rates');
    expect(publishedNamespace(hostedRepo('git@gitlab.com:team/Finance/rates')!)).toBe('gitlab.com/team/finance/rates');
    for (const namespace of ['github.com/acme/rates', 'gitlab.com/team/finance/rates']) {
      expect(isPublishedNamespace(namespace), namespace).toBe(true);
    }
    for (const namespace of ['rates', 'github.com/acme', 'github.com/acme/rates/more', 'github.com/Acme/rates', 'example.com/acme/rates']) {
      expect(isPublishedNamespace(namespace), namespace).toBe(false);
    }
  });
});

describe("a brick's source", () => {
  it('is the namespace before its module path', () => {
    const namespaces = ['rates', 'github.com/acme/rates'];
    expect(sourceBrickId('rates', 'fx.convert')).toBe('rates/fx.convert');
    expect(sourceOfBrick('rates/fx.convert', namespaces)).toEqual({ namespace: 'rates', path: 'fx.convert' });
    expect(sourceOfBrick('github.com/acme/rates/fx.convert', namespaces)).toEqual({ namespace: 'github.com/acme/rates', path: 'fx.convert' });
    // The browser's bricks, by their stored ids and by its namespace
    expect(sourceOfBrick('_private/double', [])).toEqual({ namespace: 'workspace', path: 'double' });
    expect(sourceOfBrick('workspace/double', [])).toEqual({ namespace: 'workspace', path: 'double' });
    for (const id of ['_root.lib/examples/math.sqrt', 'models/fit', 'double', 'rates/', '/fx']) {
      expect(sourceOfBrick(id, namespaces), id).toBeUndefined();
    }
  });
});

describe("the default library's versions", () => {
  it('are calendar ones, YYYY.M.N, and semver ones from 1.0.0, with a major of at most three digits', () => {
    expect(parseLibraryVersion('2026.10.1')).toEqual({ semver: false, numbers: [2026, 10, 1] });
    expect(parseLibraryVersion('1.0.0')).toEqual({ semver: true, numbers: [1, 0, 0] });
    expect(parseLibraryVersion('999.12.30')).toEqual({ semver: true, numbers: [999, 12, 30] });
    for (const version of ['0.1.0', '2026.13.1', '2026.03.1', '1000.0.0', '01.0.0', '1.0', '1.0.0rc1', 'v1.0.0', '']) {
      expect(parseLibraryVersion(version), version).toBeUndefined();
    }
  });

  it('order every calendar one before every semver one, then by their numbers', () => {
    const versions = ['2.0.0', '1.0.0', '2026.10.1', '1.10.0', '2026.3.2', '1.2.0'];
    expect(versions.sort(compareLibraryVersions)).toEqual(['2026.3.2', '2026.10.1', '1.0.0', '1.2.0', '1.10.0', '2.0.0']);
  });

  it("are spelled with a v before a semver one in the release's tag", () => {
    expect(libraryTagVersion('1.0.0')).toBe('v1.0.0');
    expect(libraryTagVersion('2026.10.1')).toBe('2026.10.1');
  });
});

describe("a git library's version tags", () => {
  it('are vX.Y.Z, or <library>/vX.Y.Z in a repo of several libraries', () => {
    expect(parseVersionTag('v1.2.0')).toEqual({ numbers: [1, 2, 0] });
    expect(parseVersionTag('rates/v10.0.3')).toEqual({ library: 'rates', numbers: [10, 0, 3] });
    for (const tag of ['1.2.0', 'v1.2', 'v01.2.0', 'v1.2.0-rc1', 'nightly', 'a/b/v1.2.0', '1rates/v1.2.0']) {
      expect(parseVersionTag(tag), tag).toBeUndefined();
    }
  });
});
