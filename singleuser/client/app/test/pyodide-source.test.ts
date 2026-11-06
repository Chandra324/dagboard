// Where a release takes Pyodide's own files from: PYODIDE_SOURCE, self by default or cdn,
// with an optional PYODIDE_FALLBACK_URL, and the folders they add to the page's CSP: jsDelivr's of
// the pinned release, never the whole host, in connect-src only.
import { describe, expect, it } from 'vitest';
import { pagePolicy } from '../vite/headers.ts';
import { pyodideCdn, pyodideOrigins } from '../vite/pyodide-source.ts';

const CDN = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/';
const MIRROR = 'https://storage.googleapis.com/mq-pyodide/314.0.7/';

describe('pyodideCdn', () => {
  it("is none for self, the default, and jsDelivr's folder of the pinned release for cdn, with the fallback when one is set", () => {
    expect(pyodideCdn({})).toBeUndefined();
    expect(pyodideCdn({ PYODIDE_SOURCE: 'self', PYODIDE_FALLBACK_URL: ' ' })).toBeUndefined();
    expect(pyodideCdn({ PYODIDE_SOURCE: 'cdn' })).toEqual({ url: CDN });
    expect(pyodideCdn({ PYODIDE_SOURCE: ' cdn ', PYODIDE_FALLBACK_URL: MIRROR })).toEqual({ url: CDN, fallback: MIRROR });
  });

  it("refuses another source, and a fallback that isn't a folder's https URL, or without cdn", () => {
    expect(() => pyodideCdn({ PYODIDE_SOURCE: 'latest' })).toThrow('PYODIDE_SOURCE must be cdn or self');
    for (const fallback of ['http://mirror.example.com/pyodide/', 'https://mirror.example.com/pyodide', 'https://mirror.example.com/p/?v=1']) {
      expect(() => pyodideCdn({ PYODIDE_SOURCE: 'cdn', PYODIDE_FALLBACK_URL: fallback }), fallback).toThrow('PYODIDE_FALLBACK_URL must be');
    }
    expect(() => pyodideCdn({ PYODIDE_FALLBACK_URL: MIRROR })).toThrow('with PYODIDE_SOURCE=cdn');
  });

  it("adds its folders to the page's connect-src only: the scripts run from blob: URLs, and jsDelivr serves any package", () => {
    expect(pyodideOrigins()).toEqual([]);
    expect(pyodideOrigins({ url: CDN, fallback: MIRROR })).toEqual([CDN, MIRROR]);
    const policy = pagePolicy(undefined, {}, { url: CDN });
    expect(policy).toBe(pagePolicy().replace(/connect-src [^;]+/, (sources) => `${sources} ${CDN}`));
    expect(policy.split('; ').filter((directive) => directive.includes('jsdelivr'))).toEqual([expect.stringMatching(/^connect-src /)]);
  });
});
