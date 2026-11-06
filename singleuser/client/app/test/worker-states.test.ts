// What a stalled page's workers say (browser/worker-states.ts): each worker's state, or that
// it threw, or that it answered nothing within 5 s, as a worker whose Python runs, or hangs, doesn't.
import type { Page } from 'playwright';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { workerStates } from '../browser/worker-states.ts';

// A page whose workers answer evaluate() as `answers` do
const pageOf = (...answers: (() => Promise<string>)[]): Page => ({ workers: () => answers.map((evaluate) => ({ evaluate })) }) as unknown as Page;

afterEach(() => {
  vi.useRealTimers();
});

describe('workerStates', () => {
  it("gives each worker's state, or that it threw, or answered nothing within 5 s", async () => {
    vi.useFakeTimers();
    const states = workerStates([
      pageOf(async () => 'worker 1 (monoserver): the pool: 1 of 3 workers: running mq.faasd.RuntimeWorker/Compute for 95 s; no call waiting'),
      pageOf(() => new Promise(() => {}), async () => {
        throw new Error('worker.evaluate: Target page, context or browser has been closed\nCall log: ...');
      }),
    ]);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(states).resolves.toBe(
      'worker 1 (monoserver): the pool: 1 of 3 workers: running mq.faasd.RuntimeWorker/Compute for 95 s; no call waiting; ' +
        'worker 2: no answer in 5 s; worker 3: worker.evaluate: Target page, context or browser has been closed',
    );
  });

  it('says so where the pages have no workers', async () => {
    await expect(workerStates([pageOf()])).resolves.toBe('no workers');
  });
});
