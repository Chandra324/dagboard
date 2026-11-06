// The monoserver's gateway methods over postMessage, failing as the ports fail: a unary call
// rejects with the gateway's error Response, and a stream throws the google.rpc.Status. A gateway
// `with` metadata sends it with each of its calls, as a sandbox's ports send its id.

import { errorResponse } from '@microquant/api-core';
import { RpcError, type CallOptions, type Client } from '@microquant/contracts/rpc';

export class Gateway {
  private readonly client: Client;
  private readonly metadata: Record<string, string>;

  constructor(client: Client, metadata: Record<string, string> = {}) {
    this.client = client;
    this.metadata = metadata;
  }

  /** A gateway on the same client whose calls also send `metadata`. */
  with(metadata: Record<string, string>): Gateway {
    return new Gateway(this.client, { ...this.metadata, ...metadata });
  }

  async call<T>(method: string, body: unknown, options?: CallOptions): Promise<T> {
    try {
      return (await this.client.unary(method, body, this.options(options))) as T;
    } catch (err) {
      throw err instanceof RpcError ? errorResponse(err.status) : err;
    }
  }

  async *stream<T>(method: string, body: unknown, options?: CallOptions): AsyncGenerator<T> {
    try {
      for await (const item of this.client.stream(method, body, this.options(options))) {
        yield item as T;
      }
    } catch (err) {
      throw err instanceof RpcError ? err.status : err;
    }
  }

  private options(options?: CallOptions): CallOptions | undefined {
    return Object.keys(this.metadata).length === 0 ? options : { ...options, metadata: { ...options?.metadata, ...this.metadata } };
  }
}

// What the gateway's own methods resolve with when the service answers google.protobuf.Empty
export const nothing = (): void => undefined;
