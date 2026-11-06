// WebAssembly's compile and instantiate, bounded, on a fake namespace: they settle as
// WebAssembly's do, or fail once the bound has passed, naming the call and its size, after which
// the bound says a call stalled.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boundWebAssembly, WASM_MILLISECONDS, type WasmScope } from '../src/wasm.ts';

// A namespace whose calls settle when `answers` says, or never
function fakeWasm(answers: { compile?: Promise<WebAssembly.Module>; instantiate?: Promise<unknown> }) {
  const calls: string[] = [];
  const wasm: WasmScope = {
    compile(bytes) {
      calls.push(`compile ${(bytes as Uint8Array).length}`);
      return answers.compile ?? new Promise(() => {});
    },
    instantiate(source, imports) {
      calls.push(`instantiate ${source instanceof Uint8Array ? source.length : 'module'} ${imports === undefined ? 'no imports' : 'imports'}`);
      return answers.instantiate ?? new Promise(() => {});
    },
  };
  return { wasm, calls };
}

describe('boundWebAssembly', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes the calls on, and settles as they do, within the bound', async () => {
    const module = {} as WebAssembly.Module;
    const { wasm, calls } = fakeWasm({ compile: Promise.resolve(module), instantiate: Promise.reject(new WebAssembly.LinkError('import missing')) });
    const stalled = boundWebAssembly(wasm);

    await expect(wasm.compile(new Uint8Array(3))).resolves.toBe(module);
    await expect(wasm.instantiate(new Uint8Array(4), {})).rejects.toThrow('import missing');
    expect(calls).toEqual(['compile 3', 'instantiate 4 imports']);
    await vi.advanceTimersByTimeAsync(WASM_MILLISECONDS);
    expect(stalled()).toBe(false);
  });

  it('fails a call that gives no answer within the bound, naming it and its size, and then says a call stalled', async () => {
    const { wasm } = fakeWasm({});
    const stalled = boundWebAssembly(wasm, 1_000);

    const instantiating = expect(wasm.instantiate(new Uint8Array(2 * 1024 * 1024), {})).rejects.toThrow('WebAssembly.instantiate of 2048 KiB gave no answer in 1 s');
    const compiling = expect(wasm.compile(new ArrayBuffer(512))).rejects.toThrow('WebAssembly.compile of 1 KiB gave no answer in 1 s');
    await vi.advanceTimersByTimeAsync(999);
    expect(stalled()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await instantiating;
    await compiling;
    expect(stalled()).toBe(true);
    const linking = expect(wasm.instantiate({} as WebAssembly.Module)).rejects.toThrow('WebAssembly.instantiate of a module gave no answer in 1 s');
    await vi.advanceTimersByTimeAsync(1_000);
    await linking;
  });

  it('bounds a namespace once, and gives the same answer again', async () => {
    const { wasm, calls } = fakeWasm({ instantiate: Promise.resolve('instance') });
    const stalled = boundWebAssembly(wasm);
    const { instantiate } = wasm;

    expect(boundWebAssembly(wasm)).toBe(stalled);
    expect(wasm.instantiate).toBe(instantiate);
    await expect(wasm.instantiate(new Uint8Array(1))).resolves.toBe('instance');
    expect(calls).toEqual(['instantiate 1 no imports']);
  });
});
