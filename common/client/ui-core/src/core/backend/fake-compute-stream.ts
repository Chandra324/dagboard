import type { DagCompute } from '@microquant/api-core';
import type {
  ComputeRequestJson,
  StreamedNodeResultsJson,
} from '@microquant/contracts/shared/dag';

/** A call to the fake computeStream, which the test feeds */
export interface FakeStreamCall {
  req: ComputeRequestJson;
  signal: AbortSignal | undefined;
  /** The stream yields these, in order */
  send(...items: StreamedNodeResultsJson[]): void;
  /** Ends the stream after what was sent, throwing `error` when there is one */
  end(error?: unknown): void;
}

type Queued = { item: StreamedNodeResultsJson } | { end: true; error: unknown };

/**
 * A `DagCompute.computeStream` for tests, as the port describes it: it yields what the test sends,
 * and an aborted signal rejects it with the signal's reason. `calls` holds each call, in order.
 */
export function fakeComputeStream(): {
  computeStream: DagCompute['computeStream'];
  calls: FakeStreamCall[];
} {
  const calls: FakeStreamCall[] = [];
  const computeStream: DagCompute['computeStream'] = (req, signal) => {
    const queue: Queued[] = [];
    let wake = () => {};
    calls.push({
      req,
      signal,
      send: (...items) => {
        queue.push(...items.map((item) => ({ item })));
        wake();
      },
      end: (error) => {
        queue.push({ end: true, error });
        wake();
      },
    });
    return (async function* () {
      for (;;) {
        signal?.throwIfAborted();
        const next = queue.shift();
        if (next === undefined) {
          await new Promise<void>((resolve) => {
            wake = resolve;
            signal?.addEventListener('abort', () => resolve(), { once: true });
          });
        } else if ('item' in next) {
          yield next.item;
        } else if (next.error !== undefined) {
          throw next.error;
        } else {
          return;
        }
      }
    })();
  };
  return { computeStream, calls };
}
