// default-sources.json's format (src/sources/default-sources.ts): the archives' folder and fetch,
// and each source built from the tree or pinned to a published release's archive.

import { describe, expect, it } from 'vitest';
import { archiveName, parseDefaultSources } from '../src/sources.ts';

const SHA = 'ab'.repeat(32);
const file = (sources: unknown[], archives: unknown = { url: 'default-sources/', fetch: 'precache' }) =>
  ({ format: 'default-sources/1', archives, sources });

describe('default-sources.json', () => {
  it('reads sources built from the tree and pinned to a release', () => {
    expect(parseDefaultSources(file([
      { name: 'brickutils', title: 'brickutils', repo: 'github.com/micro-quant/brickutils', tree: ['py/brickutils'] },
      { name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples', ref: 'library/v1.4.3', sha256: SHA },
    ], { url: 'https://cdn.example.com/sources/', fetch: 'first-use' }))).toEqual({
      format: 'default-sources/1',
      archives: { url: 'https://cdn.example.com/sources/', fetch: 'first-use' },
      sources: [
        { name: 'brickutils', title: 'brickutils', repo: 'github.com/micro-quant/brickutils', tree: ['py/brickutils'] },
        { name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples', ref: 'library/v1.4.3', sha256: SHA },
      ],
    });
  });

  it('refuses another format, and archives without a folder or a fetch it knows', () => {
    expect(() => parseDefaultSources({ ...file([]), format: 'default-sources/2' })).toThrow(/format default-sources\/1/);
    expect(() => parseDefaultSources(file([], { url: 'default-sources', fetch: 'precache' }))).toThrow(/ending in \//);
    expect(() => parseDefaultSources(file([], { url: 'default-sources/', fetch: 'later' }))).toThrow(/precache or first-use, not "later"/);
  });

  it("refuses a name a local source couldn't have, or another's", () => {
    const source = { title: 'Samples', repo: 'github.com/micro-quant/samples', tree: ['dagboards'] };
    expect(() => parseDefaultSources(file([{ ...source, name: 'Samples' }]))).toThrow(/isn't a source's name/);
    // Its dagboards' pages would be the app's own
    expect(() => parseDefaultSources(file([{ ...source, name: 'samples' }]))).toThrow(/names one of the app's pages/);
    expect(() => parseDefaultSources(file([{ ...source, name: 'workspace' }]))).toThrow(/browser workspace's name/);
    expect(() => parseDefaultSources(file([{ ...source, name: 'examples' }, { ...source, name: 'examples' }]))).toThrow(/another source is called examples/);
  });

  it('refuses a source with neither a tree nor a pinned archive, or with both', () => {
    const source = { name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples' };
    expect(() => parseDefaultSources(file([source]))).toThrow(/names its tree, or the ref and sha256/);
    expect(() => parseDefaultSources(file([{ ...source, ref: 'v1', sha256: 'abc' }]))).toThrow(/names its tree, or the ref and sha256/);
    expect(() => parseDefaultSources(file([{ ...source, tree: ['../outside'] }]))).toThrow(/tree lists its folders/);
    expect(() => parseDefaultSources(file([{ ...source, tree: [] }]))).toThrow(/tree lists its folders/);
    expect(() => parseDefaultSources(file([{ ...source, tree: ['dagboards'], ref: 'v1', sha256: SHA }]))).toThrow(/takes no ref or sha256/);
    expect(() => parseDefaultSources(file([{ ...source, repo: 'micro-quant/samples', tree: ['dagboards'] }]))).toThrow(/<host>\/<owner>\/<repo>/);
  });

  it("names an archive after its source and its SHA-256's first digits", () => {
    expect(archiveName({ name: 'brickutils', sha256: SHA })).toBe('brickutils-abababababab.zip');
  });
});
