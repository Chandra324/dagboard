// What the monoserver reads of a release's assets: their environment.json and their
// pyodide-lock.json, each fetched once it's read, and again after a read that failed, and
// the files of a library's packages, fetched ahead.
import { describe, expect, it, vi } from 'vitest';
import { environmentAssets, NoEnvironment, type LockFiles, type PythonEnvironment } from '../src/environment.ts';

const ASSETS = 'https://app.test/pyodide/';

const ENVIRONMENT: PythonEnvironment = { release: 'py-2026.10', base: ['numpy'], packages: ['scipy'], libraries: { examples: ['scipy'] }, never: [] };

const LOCK: LockFiles = {
  packages: {
    numpy: { file_name: 'numpy.whl', depends: [] },
    scipy: { file_name: 'scipy.whl', depends: ['numpy'] },
  },
};

/** A fetch of the assets that answers each URL from `files`, after failing as `fail` says for each call it names, by URL. */
function assetsFetch(fail: Record<string, Array<'offline' | number>> = {}) {
  const files: Record<string, unknown> = { 'environment.json': ENVIRONMENT, 'pyodide-lock.json': LOCK };
  return vi.fn(async (url: string): Promise<Response> => {
    const file = url.slice(ASSETS.length);
    const failure = fail[file]?.shift();
    if (failure === 'offline') {
      throw new TypeError('Failed to fetch');
    }
    if (failure !== undefined) {
      return new Response('', { status: failure, statusText: 'Failed' });
    }
    return file.endsWith('.whl') ? new Response(new Uint8Array(8)) : Response.json(files[file]);
  });
}

const calls = (fetch: ReturnType<typeof assetsFetch>, file: string) => fetch.mock.calls.filter(([url]) => url === `${ASSETS}${file}`).length;

describe("the assets' environment", () => {
  it('fetches environment.json once', async () => {
    const fetch = assetsFetch();
    const assets = environmentAssets(ASSETS, fetch);
    expect(await Promise.all([assets.environment(), assets.environment()])).toEqual([ENVIRONMENT, ENVIRONMENT]);
    expect(await assets.environment()).toEqual(ENVIRONMENT);
    expect(calls(fetch, 'environment.json')).toBe(1);
  });

  it('fetches environment.json again after a read that failed, and keeps the one that succeeds', async () => {
    const fetch = assetsFetch({ 'environment.json': ['offline', 503] });
    const assets = environmentAssets(ASSETS, fetch);
    await expect(assets.environment()).rejects.toThrow('Failed to fetch');
    await expect(assets.environment()).rejects.toThrow(`could not read ${ASSETS}environment.json: 503 Failed`);
    expect(await assets.environment()).toEqual(ENVIRONMENT);
    expect(await assets.environment()).toEqual(ENVIRONMENT);
    expect(calls(fetch, 'environment.json')).toBe(3);
  });

  it('rejects with NoEnvironment where the assets have none, and only then', async () => {
    await expect(environmentAssets(ASSETS, assetsFetch({ 'environment.json': [404] })).environment()).rejects.toBeInstanceOf(NoEnvironment);
    for (const failure of ['offline', 503] as const) {
      await expect(environmentAssets(ASSETS, assetsFetch({ 'environment.json': [failure] })).environment()).rejects.not.toBeInstanceOf(NoEnvironment);
    }
    await expect(environmentAssets(ASSETS, async () => Response.json({ base: [] })).environment()).rejects.toThrow(`${ASSETS}environment.json isn't a Python environment`);
  });
});

describe('prefetch', () => {
  it("fetches a library's packages but the base's, each once", async () => {
    const fetch = assetsFetch();
    const assets = environmentAssets(ASSETS, fetch);
    await assets.prefetch({ library: 'examples' });
    await assets.prefetch({ packages: ['scipy'] });
    expect(calls(fetch, 'scipy.whl')).toBe(1);
    expect(calls(fetch, 'numpy.whl')).toBe(0);
    expect(calls(fetch, 'pyodide-lock.json')).toBe(1);
  });

  it('fetches environment.json and pyodide-lock.json again at the next prefetch after a read that failed', async () => {
    const fetch = assetsFetch({ 'environment.json': ['offline'], 'pyodide-lock.json': [503] });
    const assets = environmentAssets(ASSETS, fetch);
    await assets.prefetch({ library: 'examples' });
    await assets.prefetch({ library: 'examples' });
    expect(calls(fetch, 'scipy.whl')).toBe(0);
    await assets.prefetch({ library: 'examples' });
    expect(calls(fetch, 'environment.json')).toBe(2);
    expect(calls(fetch, 'pyodide-lock.json')).toBe(2);
    expect(calls(fetch, 'scipy.whl')).toBe(1);
  });

  it("fetches a package's file again after a response that isn't ok, as after one that failed", async () => {
    const fetch = assetsFetch({ 'scipy.whl': [503, 'offline'] });
    const assets = environmentAssets(ASSETS, fetch);
    await assets.prefetch({ library: 'examples' });
    await assets.prefetch({ library: 'examples' });
    await assets.prefetch({ library: 'examples' });
    await assets.prefetch({ library: 'examples' });
    expect(calls(fetch, 'scipy.whl')).toBe(3);
  });
});
