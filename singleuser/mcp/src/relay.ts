// The relay to the user's open app tab: main.ts listens on
// ws://127.0.0.1:<port>/relay, 8787 by default, beside stdio or --http, and the app's tab connects
// out to it, since a page can't listen. Each tool call that needs the workspace then goes to the
// tab, which runs it on the user's own workspace and answers what the model gets
// (@microquant/contracts/mcp-relay). With no tab, the endpoint answers as it does without a relay.
//
// Who may connect: a request whose Host is this machine, against DNS rebinding as for --http, and
// whose Origin is the app's (MCP_APP_BASE), with the relay's subprotocol. Then the tab's first
// message pairs it, with the one-time code that the server prints on stderr, or says hello with
// the token a pairing gave. The server keeps only the token's SHA-256, in one file for this
// machine (TokenStore), so every server the user's clients start knows the paired tab; a new
// pairing replaces it. One tab at a time: another is refused while one is connected.
//
// Calls: one at a time per tool, each with a timeout, cancelled in the tab when the client cancels
// it or it times out, and answered with an error when the tab disconnects first. The log says when
// a tab connects or leaves and why a connection was refused, never a call's arguments or outcome,
// and never a token.
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import type { Duplex } from 'node:stream';
import type { Operation } from '@microquant/contracts/ai';
import { confirmedInApp, readOnlyInApp } from '@microquant/contracts/mcp-app';
import {
  MAX_RELAY_MESSAGE_BYTES, readTabMessage, RELAY_PATH, RELAY_SUBPROTOCOL, RelayClose, type CallMessage, type CancelMessage, type ServerMessage,
} from '@microquant/contracts/mcp-relay';
import type { RelayOutcome, ToolRelay } from './endpoint.ts';
import { isLoopbackHost } from './http.ts';
import { acceptKey, webSocket, type WebSocketConnection } from './websocket.ts';

/** Where the paired token's SHA-256 is kept, as hex. */
interface TokenStore {
  read(): string | undefined;
  write(sha256: string): void;
}

/** The store in the file at `path`, readable by the user alone, which holds `{"tokenSha256": "<hex>"}`. */
export function fileTokenStore(path: string): TokenStore {
  return {
    read() {
      try {
        const { tokenSha256 } = JSON.parse(readFileSync(path, 'utf8')) as { tokenSha256?: unknown };
        return typeof tokenSha256 === 'string' && /^[0-9a-f]{64}$/.test(tokenSha256) ? tokenSha256 : undefined;
      } catch {
        return undefined;
      }
    },
    write(sha256) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      writeFileSync(path, `${JSON.stringify({ tokenSha256: sha256 })}\n`, { mode: 0o600 });
      chmodSync(path, 0o600);
    },
  };
}

/** A store in memory, for tests. */
export function memoryTokenStore(): TokenStore {
  let kept: string | undefined;
  return { read: () => kept, write: (sha256) => (kept = sha256) };
}

// The pairing code's letters: Crockford's base 32, with no I, L, O or U to misread
const CODE_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A new pairing code, such as `7K2Q-M9XD`: 40 random bits. */
function newPairingCode(): string {
  const letters = Array.from({ length: 8 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]);
  return `${letters.slice(0, 4).join('')}-${letters.slice(4).join('')}`;
}

/** A code as the user typed it, in capitals, without spaces or hyphens. */
const normalCode = (code: string): string => code.toUpperCase().replace(/[\s-]/g, '');

const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

/** The wrong pairing codes after which the code changes, and the server prints the new one. */
export const MAX_CODE_ATTEMPTS = 5;

export interface RelayOptions {
  /** The app's files, whose origin is the only page that may connect. */
  appBase: string;
  store: TokenStore;
  /** Where each line goes. Default: stderr. */
  log?: (line: string) => void;
  /** How long a call may take in the tab, the user's confirmation included, in ms. Default: 5 minutes. */
  callTimeoutMs?: number;
  /** How long a new connection has to pair or say hello, in ms. Default: 10 seconds. */
  helloTimeoutMs?: number;
  /** How often it pings the tab, in ms, to find one that's gone. Default: 30 seconds. */
  pingIntervalMs?: number;
  /** Makes each pairing code. Default: newPairingCode. */
  newCode?: () => string;
  /** Makes each call's id. Default: a random UUID. */
  callId?: () => string;
}

export interface Relay extends ToolRelay {
  /** For the server's `upgrade` event: the tab's WebSocket, or a refusal. */
  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void;
  /** For the server's plain requests, which aren't the relay's: refused. */
  handleRequest(req: IncomingMessage, res: ServerResponse): void;
  /** The code that pairs a tab now, which changes once it's used or after MAX_CODE_ATTEMPTS wrong ones. */
  readonly pairingCode: string;
  /** Ends the tab's connection, and with it the calls it runs. */
  close(): void;
}

const CANCELLED: RelayOutcome = { text: 'Cancelled', isError: true };

// Resolves once `signal` aborts
const aborted = (signal: AbortSignal): Promise<RelayOutcome> =>
  new Promise((resolve) => (signal.aborted ? resolve(CANCELLED) : signal.addEventListener('abort', () => resolve(CANCELLED), { once: true })));

const STATUS_TEXT: Record<number, string> = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 426: 'Upgrade Required' };

// A refusal before the handshake, written to the socket, which then closes
function refuse(socket: Duplex, status: number, text: string): void {
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_TEXT[status]}\r\nConnection: close\r\nCache-Control: no-store\r\n` +
    `Content-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`,
  );
}

interface Pending {
  /** The operation's title. */
  title: string;
  settle(outcome: RelayOutcome): void;
}

export function createRelay({
  appBase, store, log = (line) => console.error(line), callTimeoutMs = 5 * 60_000, helloTimeoutMs = 10_000, pingIntervalMs = 30_000,
  newCode = newPairingCode, callId = randomUUID,
}: RelayOptions): Relay {
  const appOrigin = new URL(appBase).origin;
  let code = newCode();
  let wrongCodes = 0;
  let tab: WebSocketConnection | undefined;
  const pending = new Map<string, Pending>();
  // Each tool's last call, after which its next one goes to the tab
  const tails = new Map<string, Promise<void>>();

  const nextCode = (why: string) => {
    code = newCode();
    wrongCodes = 0;
    log(`${why}. The next pairing code is ${code}`);
  };

  const send = (connection: WebSocketConnection, message: ServerMessage) => connection.send(JSON.stringify(message));

  const notConnected = (operation: Operation<string>): RelayOutcome => ({
    text:
      `The user's dagboard.ai tab disconnected, so “${operation.title}” didn't run. ` +
      `Ask the user to open dagboard.ai at ${appBase} and let local AI apps use the workspace there, then call it again.`,
    isError: true,
  });

  const becomeTab = (connection: WebSocketConnection) => {
    tab = connection;
    log('A dagboard.ai tab connected: tools run on its workspace');
  };

  const leave = (connection: WebSocketConnection, code: number) => {
    if (tab !== connection) {
      return;
    }
    tab = undefined;
    log(`The dagboard.ai tab disconnected (${code}): tools answer as with no tab`);
    for (const [id, call] of pending) {
      pending.delete(id);
      call.settle({
        text:
          `The user's dagboard.ai tab disconnected before “${call.title}” finished, so it may or may not have run. ` +
          'Ask the user to check in the app, and to reconnect it, before calling it again.',
        isError: true,
      });
    }
  };

  // The tab's first message, which pairs it or says hello, or the connection ends
  const authenticate = (connection: WebSocketConnection, text: string) => {
    const message = readTabMessage(text);
    if (message === undefined || message.type === 'result') {
      return connection.close(RelayClose.PROTOCOL, 'The first message must pair or say hello');
    }
    if (tab !== undefined) {
      return connection.close(RelayClose.BUSY, 'Another dagboard.ai tab is connected');
    }
    if (message.type === 'pair') {
      if (normalCode(message.code) !== normalCode(code)) {
        log('Refused a tab whose pairing code was wrong');
        if (++wrongCodes >= MAX_CODE_ATTEMPTS) {
          nextCode(`${MAX_CODE_ATTEMPTS} wrong pairing codes`);
        }
        return connection.close(RelayClose.BAD_CODE, 'Wrong pairing code');
      }
      const token = randomBytes(32).toString('base64url');
      try {
        store.write(sha256(token));
      } catch (error) {
        log(`Can't keep the paired token: ${(error as Error).message}`);
        return connection.close(1011, "The server can't keep the pairing");
      }
      becomeTab(connection);
      send(connection, { type: 'paired', token });
      nextCode('Paired a dagboard.ai tab, in place of any paired before');
      return;
    }
    const kept = store.read();
    if (kept === undefined || !timingSafeEqual(Buffer.from(sha256(message.token), 'hex'), Buffer.from(kept, 'hex'))) {
      log("Refused a tab whose token isn't the paired one");
      return connection.close(RelayClose.UNPAIRED, 'Not paired: pair again');
    }
    becomeTab(connection);
    send(connection, { type: 'ready' });
  };

  const handleUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on('error', () => socket.destroy());
    if (!isLoopbackHost(req.headers.host)) {
      log("Refused a connection whose Host isn't this machine");
      return refuse(socket, 403, 'Only for this machine');
    }
    if (new URL(req.url ?? '/', 'http://relay').pathname !== RELAY_PATH) {
      return refuse(socket, 404, 'Not found');
    }
    if (req.headers.origin !== appOrigin) {
      log(`Refused a connection from a page that isn't the app's ${appOrigin}`);
      return refuse(socket, 403, "Only for dagboard.ai's tab");
    }
    const key = req.headers['sec-websocket-key'];
    const protocols = (req.headers['sec-websocket-protocol'] ?? '').split(',').map((protocol) => protocol.trim());
    if (req.headers.upgrade?.toLowerCase() !== 'websocket' || req.headers['sec-websocket-version'] !== '13' || typeof key !== 'string') {
      return refuse(socket, 400, 'A WebSocket handshake, version 13');
    }
    if (!protocols.includes(RELAY_SUBPROTOCOL)) {
      return refuse(socket, 400, `The relay speaks ${RELAY_SUBPROTOCOL}`);
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey(key)}\r\nSec-WebSocket-Protocol: ${RELAY_SUBPROTOCOL}\r\n\r\n`,
    );
    const connection = webSocket(socket, head, { maxMessageBytes: MAX_RELAY_MESSAGE_BYTES, pingIntervalMs });
    let ready = false;
    const deadline = setTimeout(() => connection.close(RelayClose.TIMEOUT, 'No pairing or hello in time'), helloTimeoutMs);
    deadline.unref();
    connection.onMessage = (text) => {
      if (!ready) {
        clearTimeout(deadline);
        authenticate(connection, text);
        ready = tab === connection;
        return;
      }
      // A type this version doesn't know is ignored, as the contract asks
      const message = readTabMessage(text);
      if (message?.type === 'result') {
        const call = pending.get(message.id);
        pending.delete(message.id);
        call?.settle({ text: message.text, isError: message.isError });
      }
    };
    connection.onClose = (code) => {
      clearTimeout(deadline);
      leave(connection, code);
    };
  };

  // Sends one call to the tab, and answers its outcome
  const run = (operation: Operation<string>, args: Record<string, unknown>, signal?: AbortSignal): Promise<RelayOutcome> => {
    const connection = tab;
    if (connection === undefined) {
      return Promise.resolve(notConnected(operation));
    }
    if (signal?.aborted) {
      return Promise.resolve(CANCELLED);
    }
    const id = callId();
    return new Promise((resolve) => {
      const cancel = (reason: CancelMessage['reason']) => {
        if (pending.delete(id)) {
          send(connection, { type: 'cancel', id, reason });
          return true;
        }
        return false;
      };
      const timer = setTimeout(() => {
        if (cancel('timeout')) {
          settle({
            text: `“${operation.title}” didn't finish in the user's dagboard.ai tab within ${Math.round(callTimeoutMs / 1000)} seconds, so it was stopped, and may have run in part.`,
            isError: true,
          });
        }
      }, callTimeoutMs);
      const aborted = () => {
        if (cancel('cancelled')) {
          settle(CANCELLED);
        }
      };
      const settle = (outcome: RelayOutcome) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', aborted);
        resolve(outcome);
      };
      signal?.addEventListener('abort', aborted, { once: true });
      pending.set(id, { title: operation.title, settle });
      const call: CallMessage = {
        type: 'call', id, name: operation.name, arguments: args, confirm: confirmedInApp(operation), readOnly: readOnlyInApp(operation),
      };
      send(connection, call);
    });
  };

  return {
    connected: () => tab !== undefined,
    call(operation, args, signal) {
      const { name } = operation;
      const turn = tails.get(name) ?? Promise.resolve();
      const ran = turn.then(() => run(operation, args, signal));
      // A call the client cancels while it waits its turn answers at once, and never reaches the tab
      const answer = signal === undefined ? ran : Promise.race([ran, aborted(signal)]);
      const tail = ran.then(() => {});
      tails.set(name, tail);
      void tail.then(() => {
        if (tails.get(name) === tail) {
          tails.delete(name);
        }
      });
      return answer;
    },
    handleUpgrade,
    handleRequest(req, res) {
      const status = !isLoopbackHost(req.headers.host) ? 403 : new URL(req.url ?? '/', 'http://relay').pathname === RELAY_PATH ? 426 : 404;
      res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', ...(status === 426 && { Upgrade: 'websocket' }) });
      res.end(status === 426 ? `A WebSocket, with the subprotocol ${RELAY_SUBPROTOCOL}` : STATUS_TEXT[status]);
    },
    get pairingCode() {
      return code;
    },
    close() {
      tab?.close(1001, 'The server is stopping');
    },
  };
}
