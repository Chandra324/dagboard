// A fake of the relay's end for the tests of local AI apps: a localStorage of the test's
// own, and a WebSocket the test drives as dagboard.ai's MCP server would.
import type { ServerMessage } from '@microquant/contracts/mcp-relay';
import type { RelaySocket } from '../src/local-ai/relay-connection.ts';

/** A localStorage of its own. */
export function memoryStorage() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

/** A WebSocket the test drives as the server would. */
export class FakeSocket {
  sent: unknown[] = [];
  closed?: number;
  onopen: RelaySocket['onopen'] = null;
  onmessage: RelaySocket['onmessage'] = null;
  onclose: RelaySocket['onclose'] = null;

  readonly url: string;
  readonly protocol: string;

  constructor(url: string, protocol: string) {
    this.url = url;
    this.protocol = protocol;
  }

  send(text: string) {
    this.sent.push(JSON.parse(text));
  }

  close(code?: number) {
    this.closed = code;
  }

  /** The server accepts the connection. */
  accept() {
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }

  receive(message: ServerMessage) {
    this.onmessage?.call(this as unknown as WebSocket, { data: JSON.stringify(message) } as MessageEvent);
  }

  /** The server closes the connection, or it never opened (1006). */
  drop(code: number) {
    this.onclose?.call(this as unknown as WebSocket, { code } as CloseEvent);
  }
}

/** Opens FakeSockets, which it keeps in `sockets`, the latest last. */
export function fakeOpen(sockets: FakeSocket[]): (url: string, protocol: string) => RelaySocket {
  return (url, protocol) => {
    const socket = new FakeSocket(url, protocol);
    sockets.push(socket);
    return socket as unknown as RelaySocket;
  };
}
