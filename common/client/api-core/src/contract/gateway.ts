// The backend the contract tests connect a port implementation to: a fake that answers gateway
// methods, `<pkg.Service>/<Method>`, with the gateway's JSON, and records every call. A harness
// connects an implementation to it through the implementation's own transport: postMessage for
// backend-worker (FakeGateway is an RPC Handler), or a fake fetch for backend-http.

import { Code, RpcError, type CallContext, type Handler } from '@microquant/contracts/rpc';
import { afterEach } from 'vitest';
import type { Backend } from '../ports.ts';

export interface GatewayCall {
  method: string;
  body: unknown;
  /** gRPC metadata, with lowercase keys, as the gateway passes on headers such as `Mq-Org`. */
  metadata: Record<string, string>;
  /** Aborts when the caller cancels the call. */
  signal: AbortSignal;
}

type Unary = (call: GatewayCall) => unknown;
type Stream = (call: GatewayCall) => AsyncIterable<unknown>;

export class FakeGateway implements Handler {
  /** Every call, in the order they arrived. */
  readonly calls: GatewayCall[] = [];
  private readonly unaries = new Map<string, Unary>();
  private readonly streams = new Map<string, Stream>();

  /** Answers a unary method with what `answer` returns. Throw an RpcError to fail the call with its status. */
  answer(method: string, answer: Unary): this {
    this.unaries.set(method, answer);
    return this;
  }

  /** Answers a server-streaming method with the items `answer` yields, and an RpcError it throws. */
  answerStream(method: string, answer: Stream): this {
    this.streams.set(method, answer);
    return this;
  }

  /** The calls to `method`. */
  callsTo(method: string): GatewayCall[] {
    return this.calls.filter((call) => call.method === method);
  }

  async unary(method: string, body: unknown, { metadata, signal }: CallContext): Promise<unknown> {
    const call = { method, body, metadata, signal };
    this.calls.push(call);
    const answer = this.unaries.get(method);
    if (answer === undefined) {
      throw new RpcError(Code.UNIMPLEMENTED, `The fake gateway has no answer for ${method}`);
    }
    return answer(call);
  }

  async *stream(method: string, body: unknown, { metadata, signal }: CallContext): AsyncIterable<unknown> {
    const call = { method, body, metadata, signal };
    this.calls.push(call);
    const answer = this.streams.get(method);
    if (answer === undefined) {
      throw new RpcError(Code.UNIMPLEMENTED, `The fake gateway has no stream for ${method}`);
    }
    yield* answer(call);
  }
}

/** A port implementation connected to the fake, and how to disconnect it. */
export interface Connection {
  backend: Backend;
  close?(): void;
}

/** Connects an implementation of the ports to `gateway`, through its own transport. */
export type Connect = (gateway: FakeGateway) => Connection;

/** Gives each test a new fake gateway and an implementation connected to it, closed after the test. */
export function harness(connect: Connect): () => { backend: Backend; gateway: FakeGateway } {
  const open: Connection[] = [];
  afterEach(() => {
    for (const connection of open.splice(0)) {
      connection.close?.();
    }
  });
  return () => {
    const gateway = new FakeGateway();
    const connection = connect(gateway);
    open.push(connection);
    return { backend: connection.backend, gateway };
  };
}

/** Resolves once the signal aborts. */
export const aborted = (signal: AbortSignal): Promise<void> =>
  signal.aborted ? Promise.resolve() : new Promise((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
