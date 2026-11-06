// DagCompute's contract: DagService's Compute, ComputeAsync and Validate.

import { Code } from '@microquant/contracts/rpc';
import type { StreamedNodeResultsJson } from '@microquant/contracts/shared/dag';
import { describe, expect, it } from 'vitest';
import { aborted, harness, type Connect } from './gateway.ts';
import { COMPUTE_REQUEST, DAG, expectRejection, failWith, nodeResults, STATUS } from './values.ts';

const COMPUTE = 'mq.dag.DagService/Compute';
const COMPUTE_ASYNC = 'mq.dag.DagService/ComputeAsync';
const VALIDATE = 'mq.dag.DagService/Validate';

const STREAM: StreamedNodeResultsJson[] = [{ computationUuid: 'c0ffee' }, { results: nodeResults(1, 21) }, { results: nodeResults(2, 42) }];

async function* streamed(items: StreamedNodeResultsJson[], then: () => Promise<void> | void = () => {}): AsyncGenerator<unknown> {
  yield* items;
  await then();
}

async function collect(stream: AsyncIterable<unknown>, each: (item: unknown, items: unknown[]) => void = () => {}): Promise<{ items: unknown[]; error?: unknown }> {
  const items: unknown[] = [];
  try {
    for await (const item of stream) {
      items.push(item);
      each(item, items);
    }
  } catch (error) {
    return { items, error };
  }
  return { items };
}

export function dagComputeContract(connect: Connect): void {
  describe('DagCompute', () => {
    const setup = harness(connect);

    it('compute sends the request to DagService/Compute and resolves with its results', async () => {
      const { backend, gateway } = setup();
      const results = { results: [nodeResults(1, 21), nodeResults(2, 42)], computationUuid: 'c0ffee' };
      gateway.answer(COMPUTE, () => results);
      await expect(backend.dagCompute.compute(COMPUTE_REQUEST)).resolves.toEqual(results);
      expect(gateway.calls).toMatchObject([{ method: COMPUTE, body: COMPUTE_REQUEST }]);
    });

    it('validate sends the DAG to DagService/Validate and resolves with the bad nodes', async () => {
      const { backend, gateway } = setup();
      const bad = { items: { '2': { code: 'MISSING_INPUT', message: 'Missing input', details: { slot: '"x"' } } } };
      gateway.answer(VALIDATE, () => bad);
      await expect(backend.dagCompute.validate(DAG)).resolves.toEqual(bad);
      expect(gateway.calls).toMatchObject([{ method: VALIDATE, body: DAG }]);
    });

    it('computeStream calls DagService/ComputeAsync, and yields the computation id and then each result, in order', async () => {
      const { backend, gateway } = setup();
      gateway.answerStream(COMPUTE_ASYNC, () => streamed(STREAM));
      const { items, error } = await collect(backend.dagCompute.computeStream(COMPUTE_REQUEST));
      expect(error).toBeUndefined();
      expect(items).toEqual(STREAM);
      expect(gateway.calls).toMatchObject([{ method: COMPUTE_ASYNC, body: COMPUTE_REQUEST }]);
    });

    it('computeStream throws the google.rpc.Status of an error, after the results before it', async () => {
      const { backend, gateway } = setup();
      gateway.answerStream(COMPUTE_ASYNC, () => streamed(STREAM.slice(0, 2), failWith({ code: Code.INTERNAL, message: 'the engine broke', details: [] })));
      const { items, error } = await collect(backend.dagCompute.computeStream(COMPUTE_REQUEST));
      expect(items).toEqual(STREAM.slice(0, 2));
      expect(error).toStrictEqual({ code: Code.INTERNAL, message: 'the engine broke', details: [] });
    });

    it('computeStream cancels the call when the signal aborts part way through, and rejects with its reason', async () => {
      const { backend, gateway } = setup();
      let cancelled = false;
      gateway.answerStream(COMPUTE_ASYNC, ({ signal }) => streamed(STREAM.slice(0, 2), async () => {
        await aborted(signal);
        cancelled = true;
      }));
      const controller = new AbortController();
      const reason = new Error('the user left the dagboard');
      const { items, error } = await collect(backend.dagCompute.computeStream(COMPUTE_REQUEST, controller.signal), (_, seen) => {
        if (seen.length === 2) {
          controller.abort(reason);
        }
      });
      expect(items).toEqual(STREAM.slice(0, 2));
      expect(error).toBe(reason);
      await expect.poll(() => cancelled).toBe(true);
    });

    it('computeStream cancels the call when the caller leaves the loop early', async () => {
      const { backend, gateway } = setup();
      gateway.answerStream(COMPUTE_ASYNC, ({ signal }) => streamed(STREAM.slice(0, 2), () => aborted(signal)));
      for await (const item of backend.dagCompute.computeStream(COMPUTE_REQUEST)) {
        expect(item).toEqual(STREAM[0]);
        break;
      }
      await expect.poll(() => gateway.callsTo(COMPUTE_ASYNC)[0]?.signal.aborted).toBe(true);
    });

    it('computeStream rejects with the reason of a signal that has already aborted', async () => {
      const { backend, gateway } = setup();
      gateway.answerStream(COMPUTE_ASYNC, () => streamed(STREAM));
      const reason = new Error('too late');
      const { items, error } = await collect(backend.dagCompute.computeStream(COMPUTE_REQUEST, AbortSignal.abort(reason)));
      expect(items).toEqual([]);
      expect(error).toBe(reason);
    });

    it('compute and validate reject with the Response of a failed call', async () => {
      const { backend, gateway } = setup();
      gateway.answer(COMPUTE, failWith(STATUS)).answer(VALIDATE, failWith(STATUS));
      await expectRejection(backend.dagCompute.compute(COMPUTE_REQUEST), STATUS);
      await expectRejection(backend.dagCompute.validate(DAG), STATUS);
    });
  });
}
