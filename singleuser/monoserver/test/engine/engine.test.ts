// What the engine adds to dagger's: results streamed as nodes finish, a limit on
// bricks running at once, a deterministic order, cancellation, and bricks' timeouts.

import { create } from '@bufbuild/protobuf';
import type { DAGJson, NodeJson, StreamedNodeResults } from '@microquant/contracts/shared/dag';
import { FunctionResponseSchema, type FunctionMetadata, type FunctionResponse } from '@microquant/contracts/shared/faasd';
import type { ValueMap } from '@microquant/contracts/shared/wire_types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DagService, DEFAULT_TIMEOUT_MILLISECONDS, type FunctionExecutor } from '../../src/engine/index.ts';
import { arc, brickMeta, fn, request, t, v, vmJson, widget } from './builders.ts';

// An f/id brick whose calls wait until the test releases them
class GatedExecutor implements FunctionExecutor {
  readonly started: string[] = [];
  readonly signals: AbortSignal[] = [];
  running = 0;
  maxRunning = 0;
  private readonly gates: (() => void)[] = [];

  async metadata(): Promise<FunctionMetadata> {
    return brickMeta({ x: t.float }, { x: t.float });
  }

  async compute(functionId: string, inputs: ValueMap | undefined, signal: AbortSignal): Promise<FunctionResponse> {
    this.started.push(functionId);
    this.signals.push(signal);
    this.maxRunning = Math.max(this.maxRunning, ++this.running);
    await new Promise<void>((resolve, reject) => {
      this.gates.push(resolve);
      signal.addEventListener('abort', () => reject(signal.reason));
    });
    this.running--;
    return create(FunctionResponseSchema, { functionId, union: { case: 'outputs', value: inputs! } });
  }

  // Lets the oldest waiting call finish
  async release(): Promise<void> {
    while (this.gates.length === 0) {
      await new Promise((r) => setTimeout(r, 1));
    }
    this.gates.shift()!();
  }
}

// n bricks that each have an input fixture, so none is skipped as an island
const independent = (n: number): DAGJson => ({
  nodes: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, fn(`b${i + 1}`, { x: { type: t.float, fixture: v.float(i) } }, { x: t.float })])),
});

const resultId = (m: StreamedNodeResults | void): number | undefined =>
  m?.uuidOrResults.case === 'results' ? m.uuidOrResults.value.id : undefined;

describe('engine additions', () => {
  it('streams the computation uuid, then each result as its node finishes', async () => {
    const executor = new GatedExecutor();
    const stream = new DagService({ executor }).computeAsync(request({
      dag: {
        nodes: { 1: widget({}, { x: t.float }), 2: fn('first', { x: t.float }, { x: t.float }), 3: fn('second', { x: t.float }, { x: t.float }) },
        arcs: [arc(1, 'x', 2, 'x'), arc(2, 'x', 3, 'x')],
      },
      outputFixtures: { 1: vmJson({ x: v.float(1) }) },
    }));
    expect((await stream.next()).value?.uuidOrResults.case).toBe('computationUuid');
    expect(resultId((await stream.next()).value)).toBe(1);
    const second = stream.next();
    await executor.release();
    expect(resultId((await second).value)).toBe(2);
    expect(executor.started).toEqual(['first', 'second']);
    await executor.release();
    expect(resultId((await stream.next()).value)).toBe(3);
    expect((await stream.next()).done).toBe(true);
  });

  it('runs at most parallelization bricks at once', async () => {
    const executor = new GatedExecutor();
    const result = new DagService({ executor, parallelization: 2 }).compute(request({ dag: independent(5) }));
    for (let i = 0; i < 5; i++) {
      await executor.release();
    }
    expect((await result).results).toHaveLength(5);
    expect(executor.maxRunning).toBe(2);
  });

  it('with parallelization 1, starts nodes in ascending id order', async () => {
    const executor = new GatedExecutor();
    const result = new DagService({ executor }).compute(request({ dag: independent(4) }));
    for (let i = 0; i < 4; i++) {
      await executor.release();
    }
    expect((await result).results.map((r) => r.id)).toEqual([1, 2, 3, 4]);
    expect(executor.started).toEqual(['b1', 'b2', 'b3', 'b4']);
  });

  it('cancels: running bricks get the abort and nothing else starts', async () => {
    const executor = new GatedExecutor();
    const controller = new AbortController();
    const stream = new DagService({ executor, parallelization: 2 }).computeAsync(request({ dag: independent(4) }), controller.signal);
    await stream.next();
    const next = stream.next();
    await executor.release();
    expect(resultId((await next).value)).toBe(1);
    const pending = stream.next();
    controller.abort();
    await expect(pending).rejects.toThrow(/abort/i);
    expect(executor.started).toEqual(['b1', 'b2', 'b3']);
    // Each brick has its own signal: b1 had finished
    expect(executor.signals.map((s) => s.aborted)).toEqual([false, true, true]);
  });

  it('cancels while a brick ignores the signal', async () => {
    const controller = new AbortController();
    const executor: FunctionExecutor = {
      metadata: async () => brickMeta({ x: t.float }, { x: t.float }),
      compute: () => new Promise(() => {}),
    };
    const result = new DagService({ executor }).compute(request({ dag: independent(1) }), controller.signal);
    await new Promise((r) => setTimeout(r, 1));
    controller.abort(new Error('stop: aborted by the test'));
    await expect(result).rejects.toThrow('stop: aborted by the test');
  });

  it('starts nothing with a signal that is already aborted', async () => {
    const executor = new GatedExecutor();
    await expect(new DagService({ executor }).compute(request({ dag: independent(2) }), AbortSignal.abort())).rejects.toThrow(/abort/i);
    expect(executor.started).toEqual([]);
  });

  it('aborts the running bricks when the reader stops early', async () => {
    const executor = new GatedExecutor();
    const stream = new DagService({ executor, parallelization: 2 }).computeAsync(request({ dag: independent(3) }));
    await stream.next();
    const next = stream.next();
    await executor.release();
    expect(resultId((await next).value)).toBe(1);
    await stream.return(undefined);
    expect(executor.started).toEqual(['b1', 'b2', 'b3']);
    expect(executor.signals.slice(1).every((s) => s.aborted)).toBe(true);
  });
});

describe('timeouts', () => {
  afterEach(() => vi.useRealTimers());

  // b1 runs until `run1` settles, which may answer its signal, and every other brick returns its input
  const executor = (run1: (signal: AbortSignal) => Promise<FunctionResponse>, signals: AbortSignal[] = []): FunctionExecutor => ({
    metadata: async () => brickMeta({ x: t.float }, { x: t.float }),
    compute: async (functionId, inputs, signal) => {
      signals.push(signal);
      return functionId === 'b1' ? run1(signal) : create(FunctionResponseSchema, { functionId, union: { case: 'outputs', value: inputs! } });
    },
  });
  const rejectOnAbort = (reason?: Error) => (signal: AbortSignal) =>
    new Promise<FunctionResponse>((_, reject) => signal.addEventListener('abort', () => reject(reason ?? signal.reason)));
  const withTimeout = (node: NodeJson, timeoutMilliseconds: number): NodeJson => ({ function: { ...node.function, timeoutMilliseconds } });

  it("fails a brick that runs past its node's timeout, and aborts its signal with a TimeoutError", async () => {
    const signals: AbortSignal[] = [];
    const dag = independent(2);
    dag.nodes![1] = withTimeout(dag.nodes![1], 20);
    const { results } = await new DagService({ executor: executor(rejectOnAbort(), signals) }).compute(request({ dag }));
    expect(results.map((r) => [r.id, r.output.case])).toEqual([[1, 'error'], [2, 'results']]);
    expect(results[0].output.value).toMatchObject({ code: 'COMPUTATION_ERROR', message: 'timed out after 20 ms' });
    expect(signals[0].aborted).toBe(true);
    expect(signals[0].reason).toMatchObject({ name: 'TimeoutError', message: 'timed out after 20 ms' });
    expect(signals[1].aborted).toBe(false);
  });

  it("keeps the timeout's error when the brick answers the abort with its own, or doesn't answer it", async () => {
    for (const run of [rejectOnAbort(new Error('KeyboardInterrupt')), () => new Promise<FunctionResponse>(() => {})]) {
      const dag = { nodes: { 1: withTimeout(independent(1).nodes![1], 5) } };
      const { results } = await new DagService({ executor: executor(run) }).compute(request({ dag }));
      expect(results[0].output.value).toMatchObject({ code: 'COMPUTATION_ERROR', message: 'timed out after 5 ms' });
    }
  });

  it('gives a brick 150 s when its node sets no timeout', async () => {
    vi.useFakeTimers();
    let settled = false;
    const result = new DagService({ executor: executor(rejectOnAbort()) }).compute(request({ dag: independent(1) }));
    void result.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MILLISECONDS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await result).results[0].output.value).toMatchObject({ code: 'COMPUTATION_ERROR', message: 'timed out after 150000 ms' });
  });

  it("doesn't count the time a brick waits for a worker, as for a seat another tab holds, in its timeout", async () => {
    vi.useFakeTimers();
    let gotWorker!: () => void;
    let signal!: AbortSignal;
    const waiting: FunctionExecutor = {
      metadata: async () => brickMeta({ x: t.float }, { x: t.float }),
      compute: (_functionId, _inputs, brickSignal, waits) => {
        signal = brickSignal;
        waits?.(true);
        gotWorker = () => waits?.(false);
        return rejectOnAbort()(brickSignal);
      },
    };
    let settled = false;
    const result = new DagService({ executor: waiting }).compute(request({ dag: { nodes: { 1: withTimeout(independent(1).nodes![1], 1_000) } } }));
    void result.then(() => {
      settled = true;
    });
    // It waits for a worker for longer than its timeout, and then runs for 999 ms of its 1 s
    await vi.advanceTimersByTimeAsync(5_000);
    gotWorker();
    await vi.advanceTimersByTimeAsync(999);
    expect(settled).toBe(false);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await result).results[0].output.value).toMatchObject({ code: 'COMPUTATION_ERROR', message: 'timed out after 1000 ms' });
    // A worker given once the brick timed out doesn't start its timeout again
    gotWorker();
    expect(vi.getTimerCount()).toBe(0);
  });
});
