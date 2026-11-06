// The shim that runs in webR's own worker, in a fake worker scope whose eval the policy
// blocks, as the app's frame does: it runs the code as a script instead, and gives back the value,
// which Emscripten keeps as the function of each EM_ASM and EM_JS and calls later. Mounting a
// package is one of those, so a lost value fails it with "ASM_CONSTS[code] is not a function".
// The whole shim on a real webR is e2e/r-bricks.e2e.ts's.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHIM_RELAY, WORKER_SHIM } from '../src/shim.ts';

/**
 * A worker's global scope with the shim installed, whose eval throws, as a policy without
 * 'unsafe-eval' makes it, and `relay`, which posts what the host posts first.
 */
function shimmed(): { scope: Record<string, unknown>; relay: (data: unknown) => void } {
  const texts = new Map<string, string>();
  let next = 0;
  // Keeps each script's text, since a Blob can't be read back synchronously
  class FakeBlob {
    parts: string[];

    constructor(parts: string[]) {
      this.parts = parts;
    }
  }
  vi.stubGlobal('Blob', FakeBlob);
  vi.stubGlobal('URL', {
    createObjectURL: (blob: FakeBlob) => {
      const url = `blob:script/${next++}`;
      texts.set(url, blob.parts.join(''));
      return url;
    },
    revokeObjectURL: () => {},
  });
  const listeners: ((event: unknown) => void)[] = [];
  const scope: Record<string, unknown> = {
    // As importScripts does: it runs the script in the worker's scope, and throws its parse error
    importScripts: (url: string) => {
      const text = texts.get(url);
      if (text === undefined) {
        throw new Error(`no script at ${url}`);
      }
      new Function('self', text)(scope);
    },
    fetch: () => Promise.reject(new Error('not used here')),
    eval: () => {
      throw new EvalError('blocked by the policy');
    },
    XMLHttpRequest: class {},
    location: { protocol: 'blob:' },
    addEventListener: (_type: string, listener: (event: unknown) => void) => listeners.push(listener),
  };
  new Function('self', WORKER_SHIM)(scope);
  return {
    scope,
    relay: (data: unknown) => {
      for (const listener of listeners) {
        listener({ data, ports: [], stopImmediatePropagation: () => {} });
      }
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the shim in webR's worker", () => {
  it('runs as text, with nothing outside it', () => {
    expect(() => new Function(WORKER_SHIM)).not.toThrow();
    expect(WORKER_SHIM).toMatch(/^\(function webrWorkerShim\(/);
  });

  it("gives back the function of an EM_ASM or EM_JS, which Emscripten ends with a semicolon", () => {
    const evaluate = shimmed().scope.eval as (code: string) => unknown;
    // What Emscripten's addEmAsm passes: a function of the snippet's arguments, with a body
    const asm = evaluate('(a0, a1) => { return a0 + a1; };');
    expect(typeof asm).toBe('function');
    expect((asm as (a: number, b: number) => number)(2, 3)).toBe(5);
    // And addEmJs's: an arrow function of one expression
    const js = evaluate('(ptr) => ptr * 2;');
    expect((js as (ptr: number) => number)(21)).toBe(42);
  });

  it('runs statements it can\'t take as an expression, whose value is lost, and leaves a non-string alone', () => {
    const { scope } = shimmed();
    const evaluate = scope.eval as (code: unknown) => unknown;
    expect(evaluate('self.ran = "yes"; self.ran += "!";')).toBeUndefined();
    expect(scope.ran).toBe('yes!');
    expect(evaluate('1 + 1;')).toBe(2);
    const fn = () => 0;
    expect(evaluate(fn)).toBe(fn);
  });

  it("relays a synchronous arraybuffer request for a file under the assets, as mounting a package makes one", () => {
    const { scope, relay } = shimmed();
    const bytes = new TextEncoder().encode('a package');
    const url = 'https://app/webr/packages/MASS_7.3-66.tgz';
    relay({ type: SHIM_RELAY, assets: 'https://app/webr/', files: { [url]: { status: 200, bytes } } });
    const request = new (scope.XMLHttpRequest as new () => XMLHttpRequest)();
    request.open('GET', url, false);
    request.responseType = 'arraybuffer';
    request.send(null);
    expect(request.status).toBe(200);
    expect(new Uint8Array(request.response as ArrayBuffer)).toEqual(bytes);
    expect(request.getResponseHeader('content-length')).toBe(String(bytes.length));
  });
});
