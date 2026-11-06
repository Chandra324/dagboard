// What the workers of a page that stalled are doing: each worker's mqState(), with which the
// monoserver describes its pool and a Pyodide host says what it's doing and the files it waits for,
// or that the worker didn't answer within 5 s, as one whose Python runs, or hangs, doesn't. The
// browser tests log it for a failed test, and browser/pyodide.ts for a call that got no answer,
// since CI's traces may be out of reach. Each worker says it when it can, within the 5 s, so a
// Pyodide host that is starting Pyodide may answer after the monoserver, and say what it is doing
// by then. In WebKit, a page's workers include those its frames start, such as the Pyodide hosts'
// frame's.
import type { Page } from 'playwright';

const ANSWER_MS = 5_000;

/** Each worker of `pages`, by its name, and what it's doing, or why it doesn't say. */
export async function workerStates(pages: readonly Page[]): Promise<string> {
  const workers = pages.flatMap((page) => page.workers());
  const states = await Promise.all(workers.map((worker, i) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve(`worker ${i + 1}: no answer in ${ANSWER_MS / 1000} s`), ANSWER_MS);
    });
    const state = worker
      .evaluate((n) => `worker ${n} (${self.name}): ${(globalThis as { mqState?: () => string }).mqState?.() ?? 'no state'}`, i + 1)
      .catch((err: unknown) => `worker ${i + 1}: ${(err instanceof Error ? err.message : String(err)).split('\n')[0]}`);
    return Promise.race([state, late]).finally(() => clearTimeout(timer));
  }));
  return states.length === 0 ? 'no workers' : states.join('; ');
}
