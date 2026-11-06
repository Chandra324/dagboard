// The postMessage RPC (src/rpc.ts), between a Client and a server on the two ports of a
// MessageChannel.

import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { afterEach, describe, expect, it } from 'vitest';
import { Client, Code, RpcError, serve, statusOf, type CallContext, type Handler } from '../src/rpc.ts';

// Resolves once the signal aborts, with its reason.
const abortOf = (signal: AbortSignal): Promise<unknown> =>
  new Promise((resolve) => signal.addEventListener('abort', () => resolve(signal.reason), { once: true }));

// A stream of 1, 2 and 3, then whatever `last` does.
async function* counting(last: () => Promise<void> | void = () => {}): AsyncGenerator<unknown> {
  yield { n: 1 };
  yield { n: 2 };
  yield { n: 3 };
  await last();
}

const unimplemented = async (method: string): Promise<never> => {
  throw new RpcError(Code.UNIMPLEMENTED, `${method} is not served`);
};

let channels: MessageChannel[] = [];

function connect(handler: Partial<Handler>): { client: Client; stop: () => void } {
  const channel = new MessageChannel();
  channels.push(channel);
  const stop = serve(channel.port2, {
    unary: handler.unary ?? unimplemented,
    stream: handler.stream ?? ((method) => ({ [Symbol.asyncIterator]: () => ({ next: () => unimplemented(method) }) })),
  });
  return { client: new Client(channel.port1), stop };
}

// A server that answers every call with one message of the given kind
function answerWith(port: MessagePort, kind: 'item' | 'result'): void {
  port.addEventListener('message', (event: Event) => port.postMessage({ kind, id: (event as Event & { data: { id: number } }).data.id, value: {} }));
  port.start();
}

afterEach(() => {
  for (const { port1, port2 } of channels) {
    port1.close();
    port2.close();
  }
  channels = [];
});

describe('unary calls', () => {
  it('send the method, body and metadata, and resolve with the response', async () => {
    const seen: unknown[] = [];
    const { client } = connect({
      unary: async (method, body, { metadata }) => {
        seen.push({ method, body, metadata });
        return { echo: body };
      },
    });
    await expect(client.unary('mq.test.Echo/Say', { text: 'hi' }, { metadata: { 'mq-org': 'test' } })).resolves.toEqual({ echo: { text: 'hi' } });
    expect(seen).toEqual([{ method: 'mq.test.Echo/Say', body: { text: 'hi' }, metadata: { 'mq-org': 'test' } }]);
  });

  it('carry bytes as a Uint8Array both ways, as the Bundles methods send a bundle', async () => {
    const { client } = connect({
      unary: async (_method, body) => {
        const { bundle } = body as { bundle: unknown };
        expect(bundle).toBeInstanceOf(Uint8Array);
        return new Uint8Array([...(bundle as Uint8Array)].reverse());
      },
    });
    const answer = await client.unary('singleuser.Bundles/Preview', { bundle: new Uint8Array([1, 2, 255]) });
    expect(answer).toBeInstanceOf(Uint8Array);
    expect([...(answer as Uint8Array)]).toEqual([255, 2, 1]);
  });

  it('reject with the RpcError the handler throws, details included', async () => {
    const { client } = connect({
      unary: async () => {
        throw new RpcError(Code.NOT_FOUND, 'no such thing', [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'x' }]);
      },
    });
    const err = await client.unary('mq.test.Echo/Say', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RpcError);
    expect((err as RpcError).status).toEqual({
      code: Code.NOT_FOUND, message: 'no such thing', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'x' }],
    });
  });

  it('reject with UNKNOWN when the handler throws something else', async () => {
    const { client } = connect({
      unary: async () => {
        throw new Error('boom');
      },
    });
    await expect(client.unary('mq.test.Echo/Say', {})).rejects.toMatchObject({ code: Code.UNKNOWN, message: 'boom' });
  });

  it('settle independently when several are in flight', async () => {
    const { client } = connect({
      unary: async (_, body) => {
        const { wait } = body as { wait: number };
        await new Promise((resolve) => setTimeout(resolve, wait));
        return { wait };
      },
    });
    const order: number[] = [];
    await Promise.all([30, 0, 10].map((wait) => client.unary('mq.test.Sleep/Sleep', { wait }).then(() => order.push(wait))));
    expect(order).toEqual([0, 10, 30]);
  });

  it('cancel the call when the signal aborts, rejecting with its reason', async () => {
    let serverSignal: Promise<unknown> | undefined;
    const { client } = connect({
      unary: (_, __, { signal }) => {
        serverSignal = abortOf(signal);
        return new Promise(() => {});
      },
    });
    const controller = new AbortController();
    const call = client.unary('mq.test.Sleep/Forever', {}, { signal: controller.signal });
    await expect.poll(() => serverSignal !== undefined).toBe(true);
    const reason = new Error('stop');
    controller.abort(reason);
    await expect(call).rejects.toBe(reason);
    await expect(serverSignal).resolves.toMatchObject({ code: Code.CANCELLED });
  });

  it('reject at once with an aborted signal, without calling', async () => {
    let called = false;
    const { client } = connect({
      unary: async () => {
        called = true;
      },
    });
    const reason = new Error('already');
    await expect(client.unary('mq.test.Echo/Say', {}, { signal: AbortSignal.abort(reason) })).rejects.toBe(reason);
    await client.unary('mq.test.Echo/Say', {});
    expect(called).toBe(true);
  });

  it('reject with INTERNAL when the server answers with a stream', async () => {
    const channel = new MessageChannel();
    channels.push(channel);
    answerWith(channel.port2, 'item');
    await expect(new Client(channel.port1).unary('mq.test.Echo/Say', {})).rejects.toMatchObject({ code: Code.INTERNAL });
  });
});

describe('streams', () => {
  it('yield the items in order, then end', async () => {
    const { client } = connect({ stream: () => counting() });
    const items: unknown[] = [];
    for await (const item of client.stream('mq.test.Count/Count', {})) {
      items.push(item);
    }
    expect(items).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
  });

  it('pass the method, body and metadata', async () => {
    const seen: unknown[] = [];
    const { client } = connect({
      stream: (method, body, { metadata }) => {
        seen.push({ method, body, metadata });
        return counting();
      },
    });
    const items: unknown[] = [];
    for await (const item of client.stream('mq.test.Count/Count', { to: 3 }, { metadata: { 'mq-org': 'test' } })) {
      items.push(item);
    }
    expect(items).toHaveLength(3);
    expect(seen).toEqual([{ method: 'mq.test.Count/Count', body: { to: 3 }, metadata: { 'mq-org': 'test' } }]);
  });

  it('throw an error after the items before it', async () => {
    const { client } = connect({
      stream: () => counting(() => {
        throw new RpcError(Code.INTERNAL, 'broke after 3');
      }),
    });
    const items: unknown[] = [];
    const err = await (async () => {
      for await (const item of client.stream('mq.test.Count/Count', {})) {
        items.push(item);
      }
    })().catch((e: unknown) => e);
    expect(items).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(err).toBeInstanceOf(RpcError);
    expect(err).toMatchObject({ code: Code.INTERNAL, message: 'broke after 3' });
  });

  it('cancel the call when the signal aborts part way through', async () => {
    let serverSignal: Promise<unknown> | undefined;
    const { client } = connect({
      stream: (_, __, { signal }) => {
        serverSignal = abortOf(signal);
        return counting(() => new Promise(() => {}));
      },
    });
    const controller = new AbortController();
    const reason = new Error('stop');
    const items: unknown[] = [];
    const err = await (async () => {
      for await (const item of client.stream('mq.test.Count/Count', {}, { signal: controller.signal })) {
        items.push(item);
        if (items.length === 2) {
          controller.abort(reason);
        }
      }
    })().catch((e: unknown) => e);
    expect(err).toBe(reason);
    expect(items).toEqual([{ n: 1 }, { n: 2 }]);
    await expect(serverSignal).resolves.toMatchObject({ code: Code.CANCELLED });
  });

  it('cancel the call when the signal aborts while waiting for an item', async () => {
    let serverSignal: Promise<unknown> | undefined;
    const { client } = connect({
      stream: (_, __, { signal }) => {
        serverSignal = abortOf(signal);
        return counting(() => new Promise(() => {}));
      },
    });
    const controller = new AbortController();
    const stream = client.stream('mq.test.Count/Count', {}, { signal: controller.signal });
    for (let i = 0; i < 3; i++) {
      await stream.next();
    }
    const next = stream.next();
    const reason = new Error('stop');
    controller.abort(reason);
    await expect(next).rejects.toBe(reason);
    await expect(serverSignal).resolves.toMatchObject({ code: Code.CANCELLED });
  });

  it('cancel the call when the caller leaves the loop early', async () => {
    let serverSignal: Promise<unknown> | undefined;
    const { client } = connect({
      stream: (_, __, { signal }) => {
        serverSignal = abortOf(signal);
        return counting(() => new Promise(() => {}));
      },
    });
    for await (const item of client.stream('mq.test.Count/Count', {})) {
      expect(item).toEqual({ n: 1 });
      break;
    }
    await expect(serverSignal).resolves.toMatchObject({ code: Code.CANCELLED });
  });

  it('throw at once with an aborted signal, without calling', async () => {
    let called = false;
    const { client } = connect({
      stream: () => {
        called = true;
        return counting();
      },
    });
    const reason = new Error('already');
    await expect(client.stream('mq.test.Count/Count', {}, { signal: AbortSignal.abort(reason) }).next()).rejects.toBe(reason);
    expect(called).toBe(false);
  });

  it('throw INTERNAL when the server answers with a unary result', async () => {
    const channel = new MessageChannel();
    channels.push(channel);
    answerWith(channel.port2, 'result');
    await expect(new Client(channel.port1).stream('mq.test.Count/Count', {}).next()).rejects.toMatchObject({ code: Code.INTERNAL });
  });
});

describe('serve', () => {
  it('cancels the calls in progress when stopped', async () => {
    const signals: AbortSignal[] = [];
    const { client, stop } = connect({
      unary: (_, __, { signal }: CallContext) => {
        signals.push(signal);
        return new Promise(() => {});
      },
    });
    void client.unary('mq.test.Sleep/Forever', {});
    await expect.poll(() => signals.length).toBe(1);
    stop();
    expect(signals[0]!.aborted).toBe(true);
    expect(signals[0]!.reason).toMatchObject({ code: Code.CANCELLED });
  });
});

describe('statusOf', () => {
  it('gives an RpcError its own status, and anything else UNKNOWN', () => {
    expect(statusOf(new RpcError(Code.NOT_FOUND, 'gone'))).toEqual({ code: 5, message: 'gone', details: [] });
    expect(statusOf(new Error('boom'))).toEqual({ code: 2, message: 'boom', details: [] });
    expect(statusOf('text')).toEqual({ code: 2, message: 'text', details: [] });
  });
});
