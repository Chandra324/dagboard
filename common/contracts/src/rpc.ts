// The postMessage RPC between the single-user app and its monoserver. The app calls
// gateway methods, `<pkg.Service>/<Method>` such as `mq.dag.DagService/Compute`, with the API
// gateway's JSON, over a MessagePort. A unary call resolves to one JSON value and a server stream
// to an async iterator of them. An AbortSignal cancels either across the port, and a failed call
// rejects with the google.rpc.Status the service answered, as an RpcError.
//
// Both ends are here because the app's backend-worker and the monoserver may share only the
// contracts.

/** gRPC status codes. */
export const Code = {
  OK: 0,
  CANCELLED: 1,
  UNKNOWN: 2,
  INVALID_ARGUMENT: 3,
  DEADLINE_EXCEEDED: 4,
  NOT_FOUND: 5,
  ALREADY_EXISTS: 6,
  PERMISSION_DENIED: 7,
  RESOURCE_EXHAUSTED: 8,
  FAILED_PRECONDITION: 9,
  ABORTED: 10,
  OUT_OF_RANGE: 11,
  UNIMPLEMENTED: 12,
  INTERNAL: 13,
  UNAVAILABLE: 14,
  DATA_LOSS: 15,
  UNAUTHENTICATED: 16,
} as const;

/** google.rpc.Status in protojson, as the gateway writes it in an error body. */
export interface RpcStatus {
  code: number;
  message: string;
  details: unknown[];
}

/** A call that failed with a gRPC status. */
export class RpcError extends Error {
  name = 'RpcError';
  readonly code: number;
  readonly details: unknown[];

  constructor(code: number, message: string, details: unknown[] = []) {
    super(message);
    this.code = code;
    this.details = details;
  }

  get status(): RpcStatus {
    return { code: this.code, message: this.message, details: this.details };
  }
}

/** The status a thrown value stands for: its own for an RpcError, else UNKNOWN, as gRPC answers a plain error. */
export function statusOf(err: unknown): RpcStatus {
  if (err instanceof RpcError) {
    return err.status;
  }
  return { code: Code.UNKNOWN, message: err instanceof Error ? err.message : String(err), details: [] };
}

/** The data of the first message the app posts to a monoserver worker, with the port to serve transferred. */
export const CONNECT = 'mq.rpc.connect';

/** What the client posts. A stream call's `stream` is true. */
export type ClientMessage =
  | { kind: 'call'; id: number; method: string; body: unknown; metadata: Record<string, string>; stream: boolean }
  | { kind: 'cancel'; id: number };

/** What the server posts: a unary call's result, a stream's items and end, or a call's error. */
export type ServerMessage =
  | { kind: 'result'; id: number; value: unknown }
  | { kind: 'item'; id: number; value: unknown }
  | { kind: 'end'; id: number }
  | { kind: 'error'; id: number; status: RpcStatus };

/** A MessagePort, or anything that posts and receives messages like one. Its events are MessageEvents. */
export interface Endpoint {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: Event) => void): void;
  removeEventListener(type: 'message', listener: (event: Event) => void): void;
  /** A MessagePort delivers nothing to its listeners until it is started. */
  start?(): void;
}

export interface CallOptions {
  /** gRPC metadata, with lowercase keys, as the gateway passes headers such as `Mq-Org` on. */
  metadata?: Record<string, string>;
  signal?: AbortSignal;
}

/** What a server's handler gets with each call. The signal aborts when the client cancels. */
export interface CallContext {
  metadata: Record<string, string>;
  signal: AbortSignal;
}

/** Answers calls. Throw an RpcError to fail one with its status. */
export interface Handler {
  unary(method: string, body: unknown, context: CallContext): Promise<unknown>;
  stream(method: string, body: unknown, context: CallContext): AsyncIterable<unknown>;
}

/** Serves `handler` on `endpoint` until the returned function is called, which cancels the calls in progress. */
export function serve(endpoint: Endpoint, handler: Handler): () => void {
  const calls = new Map<number, AbortController>();
  const post = (message: ServerMessage): void => endpoint.postMessage(message);

  const run = async (id: number, method: string, body: unknown, stream: boolean, context: CallContext): Promise<void> => {
    try {
      if (stream) {
        for await (const value of handler.stream(method, body, context)) {
          if (context.signal.aborted) {
            return;
          }
          post({ kind: 'item', id, value });
        }
        post({ kind: 'end', id });
      } else {
        const value = await handler.unary(method, body, context);
        post({ kind: 'result', id, value });
      }
    } catch (err) {
      // A cancelled call's client has stopped listening.
      if (!context.signal.aborted) {
        post({ kind: 'error', id, status: statusOf(err) });
      }
    }
  };

  const listener = (event: Event): void => {
    const message = dataOf(event) as ClientMessage;
    if (message?.kind === 'cancel') {
      calls.get(message.id)?.abort(new RpcError(Code.CANCELLED, 'The client cancelled the call'));
    } else if (message?.kind === 'call') {
      const controller = new AbortController();
      calls.set(message.id, controller);
      const context = { metadata: message.metadata ?? {}, signal: controller.signal };
      void run(message.id, message.method, message.body, message.stream, context).finally(() => calls.delete(message.id));
    }
  };

  endpoint.addEventListener('message', listener);
  endpoint.start?.();
  return () => {
    endpoint.removeEventListener('message', listener);
    for (const controller of calls.values()) {
      controller.abort(new RpcError(Code.CANCELLED, 'The server stopped'));
    }
  };
}

/** Calls the methods a server serves on the other end of `endpoint`. */
export class Client {
  private readonly endpoint: Endpoint;
  private readonly calls = new Map<number, (message: ServerMessage) => void>();
  private nextId = 1;

  private readonly listener = (event: Event): void => {
    const message = dataOf(event) as ServerMessage;
    if (typeof message?.id === 'number') {
      this.calls.get(message.id)?.(message);
    }
  };

  constructor(endpoint: Endpoint) {
    this.endpoint = endpoint;
    endpoint.addEventListener('message', this.listener);
    endpoint.start?.();
  }

  /** Stops listening. Calls in progress never settle. */
  close(): void {
    this.endpoint.removeEventListener('message', this.listener);
    this.calls.clear();
  }

  /** Resolves with the method's response, or rejects with an RpcError, or with the signal's reason when it aborts. */
  unary(method: string, body: unknown, { metadata = {}, signal }: CallOptions = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      const id = this.nextId++;
      const abort = (): void => {
        this.calls.delete(id);
        this.post({ kind: 'cancel', id });
        reject(signal!.reason);
      };
      signal?.addEventListener('abort', abort, { once: true });
      this.calls.set(id, (message) => {
        this.calls.delete(id);
        signal?.removeEventListener('abort', abort);
        if (message.kind === 'result') {
          resolve(message.value);
        } else {
          reject(errorOf(message, method));
        }
      });
      this.post({ kind: 'call', id, method, body, metadata, stream: false });
    });
  }

  /**
   * Yields the method's responses as they arrive. The call starts on the first `next()`. An error
   * is thrown as an RpcError after the items before it. Aborting the signal, or leaving the loop
   * early, cancels the call, and an abort rejects with the signal's reason.
   */
  async *stream(method: string, body: unknown, { metadata = {}, signal }: CallOptions = {}): AsyncGenerator<unknown> {
    signal?.throwIfAborted();
    const id = this.nextId++;
    const queue: ServerMessage[] = [];
    // Wakes the loop for a message or an abort
    let wake: (() => void) | undefined;
    const onAbort = (): void => wake?.();
    signal?.addEventListener('abort', onAbort, { once: true });
    this.calls.set(id, (message) => {
      queue.push(message);
      wake?.();
    });
    let settled = false;
    try {
      this.post({ kind: 'call', id, method, body, metadata, stream: true });
      for (;;) {
        signal?.throwIfAborted();
        if (queue.length === 0) {
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
          continue;
        }
        const message = queue.shift()!;
        if (message.kind === 'item') {
          yield message.value;
        } else if (message.kind === 'end') {
          settled = true;
          return;
        } else {
          settled = true;
          throw errorOf(message, method);
        }
      }
    } finally {
      signal?.removeEventListener('abort', onAbort);
      this.calls.delete(id);
      if (!settled) {
        this.post({ kind: 'cancel', id });
      }
    }
  }

  private post(message: ClientMessage): void {
    this.endpoint.postMessage(message);
  }
}

const dataOf = (event: Event): unknown => (event as Event & { data: unknown }).data;

// The error a call's last message stands for: its status, or a protocol error when a unary call
// got stream messages or a stream got a unary result.
function errorOf(message: ServerMessage, method: string): RpcError {
  if (message.kind === 'error') {
    return new RpcError(message.status.code, message.status.message, message.status.details);
  }
  return new RpcError(Code.INTERNAL, `${method} answered with an unexpected ${message.kind} message`);
}
