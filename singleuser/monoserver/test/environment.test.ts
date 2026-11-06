// The managed R environment as the monoserver reads it from the webR host's assets: read
// once, refused where the file isn't one, and a source's R library refused, by name, for a package
// off it.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { environmentAssets, type PythonEnvironment } from '@microquant/pyodide-host/environment';
import { R_ALLOWED, R_BASE, type REnvironment } from '@microquant/webr-host/environment';
import { describe, expect, it, vi } from 'vitest';
import { refuseRDeclarations, rEnvironmentAssets, sourcesEnvironment } from '../src/environment.ts';

const ENVIRONMENT: REnvironment = { base: [...R_BASE], packages: [...R_ALLOWED], libraries: { rexamples: ['survival', 'MASS', 'nlme'] } };

describe('the managed R environment', () => {
  it("reads the assets' environment.json once", async () => {
    const fetch = vi.fn(async () => Response.json(ENVIRONMENT));
    const environment = rEnvironmentAssets('https://app/webr/', fetch);
    expect(await environment()).toEqual(ENVIRONMENT);
    expect(await environment()).toEqual(ENVIRONMENT);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('https://app/webr/environment.json');
  });

  it("reads the assets' environment.json again after a read that failed", async () => {
    let calls = 0;
    const fetch = vi.fn(async () => (++calls === 1 ? new Response('', { status: 503, statusText: 'Service Unavailable' }) : Response.json(ENVIRONMENT)));
    const environment = rEnvironmentAssets('https://app/webr/', fetch);
    await expect(environment()).rejects.toThrow('could not read https://app/webr/environment.json: 503 Service Unavailable');
    expect(await environment()).toEqual(ENVIRONMENT);
    expect(await environment()).toEqual(ENVIRONMENT);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects where the assets have none, or a file that isn\'t one', async () => {
    await expect(rEnvironmentAssets('a/', async () => new Response('', { status: 404, statusText: 'Not Found' }))()).rejects.toThrow('could not read a/environment.json: 404 Not Found');
    await expect(rEnvironmentAssets('a/', async () => Response.json({ base: [], packages: [] }))()).rejects.toThrow("a/environment.json isn't an R environment");
  });

  it("refuses an R library that declares a package off the base and the allow-list, naming it", () => {
    expect(() => refuseRDeclarations(ENVIRONMENT, 'mylib', ['stats', 'bit64', 'survival', 'MASS'])).not.toThrow();
    const refusal = (declared: string[]) => {
      try {
        refuseRDeclarations(ENVIRONMENT, 'mylib', declared);
      } catch (err) {
        return err as RpcError;
      }
      return undefined;
    };
    expect(refusal(['MASS', 'ggplot2'])).toMatchObject({ code: Code.INVALID_ARGUMENT, message: "mylib's DESCRIPTION declares ggplot2 in Depends or Imports, which isn't in dagboard.ai's R environment" });
    expect(refusal(['dplyr', 'ggplot2'])?.message).toBe("mylib's DESCRIPTION declares dplyr, ggplot2 in Depends or Imports, which aren't in dagboard.ai's R environment");
  });
});

describe('the managed Python environment, as adding a source checks a library against it', () => {
  const PYTHON: PythonEnvironment = { release: 'py-2026.10', base: ['numpy'], packages: ['scipy'], libraries: {}, never: [] };

  it("is the assets' environment, or none where the assets have no environment.json", async () => {
    expect(await sourcesEnvironment(environmentAssets('a/', async () => Response.json(PYTHON)))()).toEqual(PYTHON);
    expect(await sourcesEnvironment(environmentAssets('a/', async () => new Response('', { status: 404, statusText: 'Not Found' })))()).toBeUndefined();
  });

  it("refuses with UNAVAILABLE where it couldn't be read, and reads it again at the next add", async () => {
    let calls = 0;
    const environment = sourcesEnvironment(environmentAssets('a/', async () => {
      if (++calls === 1) {
        throw new TypeError('Failed to fetch');
      }
      return Response.json(PYTHON);
    }));
    await expect(environment()).rejects.toMatchObject({
      code: Code.UNAVAILABLE,
      message: "The app couldn't read its Python environment to check the library against: Failed to fetch. Try again",
    });
    expect(await environment()).toEqual(PYTHON);
  });
});
