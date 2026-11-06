// WebAssembly's compile and instantiate, bounded. Pyodide's loader instantiates each
// package's shared library, one after another, with WebAssembly.instantiate, as Start loads the
// host's package. In WebKit, now and then, one of those never settled, while the worker went on
// answering, so Start waited for good, and so did every brick behind it. Bounded, the call fails,
// naming itself, and the worker's Pyodide counts as failed: Start, or the brick whose imports
// loaded the library, fails UNAVAILABLE, and the monoserver's pool terminates the worker and runs
// the call once more in another. Only the calls given the bytes or a module are bounded: the
// streaming ones take as long as their download.

/** How long WebAssembly.compile or instantiate has to settle before it fails. */
export const WASM_MILLISECONDS = 30_000;

/** The WebAssembly namespace, as boundWebAssembly changes it. */
export interface WasmScope {
  compile(bytes: BufferSource): Promise<WebAssembly.Module>;
  instantiate(source: BufferSource | WebAssembly.Module, imports?: WebAssembly.Imports): Promise<unknown>;
}

const sizeOf = (source: unknown): string =>
  ArrayBuffer.isView(source) || source instanceof ArrayBuffer ? `${Math.round(source.byteLength / 1024)} KiB` : 'a module';

/**
 * Bounds `wasm`'s compile and instantiate to `ms` each, once, and gives a function that says
 * whether one of them has failed for want of an answer.
 */
export function boundWebAssembly(wasm: WasmScope = WebAssembly as unknown as WasmScope, ms = WASM_MILLISECONDS): () => boolean {
  const known = STALLED.get(wasm);
  if (known !== undefined) {
    return known;
  }
  let stalled = false;
  // Settles as `promise` does, or fails once `ms` have passed
  const bounded = <T>(what: string, promise: Promise<T>): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        stalled = true;
        reject(new Error(`${what} gave no answer in ${ms / 1000} s`));
      }, ms);
    });
    return Promise.race([promise, late]).finally(() => clearTimeout(timer));
  };
  const { compile, instantiate } = wasm;
  wasm.compile = (bytes) => bounded(`WebAssembly.compile of ${sizeOf(bytes)}`, compile.call(wasm, bytes));
  wasm.instantiate = (source, imports) => bounded(`WebAssembly.instantiate of ${sizeOf(source)}`, instantiate.call(wasm, source, imports));
  const hasStalled = (): boolean => stalled;
  STALLED.set(wasm, hasStalled);
  return hasStalled;
}

const STALLED = new WeakMap<WasmScope, () => boolean>();
