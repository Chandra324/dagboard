// The little of WebSocket (RFC 6455) the relay needs, so the package keeps no dependencies: the
// server's handshake answer, and a connection over a socket that sends and reads text messages,
// answers pings, sends its own to find a dead peer, and closes with a code and a reason. Binary
// messages and extensions aren't spoken: a binary message closes the connection (1003), and no
// extension is accepted in the handshake. The tests' fake tab is a client of the same connection,
// which masks what it sends, as a client must.
import { createHash, randomBytes } from 'node:crypto';
import type { Duplex } from 'node:stream';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** The Sec-WebSocket-Accept answer to a handshake's Sec-WebSocket-Key. */
export const acceptKey = (key: string): string => createHash('sha1').update(key + GUID).digest('base64');

const Opcode = { Continuation: 0x0, Text: 0x1, Binary: 0x2, Close: 0x8, Ping: 0x9, Pong: 0xa } as const;

/** The close codes of RFC 6455 that the connection itself uses. */
const CloseCode = {
  NORMAL: 1000,
  GOING_AWAY: 1001,
  PROTOCOL_ERROR: 1002,
  UNSUPPORTED: 1003,
  NO_STATUS: 1005,
  ABNORMAL: 1006,
  INVALID_DATA: 1007,
  TOO_BIG: 1009,
} as const;

/** One frame, masked when a client sends it. */
function encodeFrame(opcode: number, payload: Buffer, mask: boolean): Buffer {
  const length = payload.length;
  const lengthBytes = length < 126 ? 0 : length < 0x10000 ? 2 : 8;
  const head = Buffer.alloc(2 + lengthBytes + (mask ? 4 : 0));
  head[0] = 0x80 | opcode;
  head[1] = (mask ? 0x80 : 0) | (lengthBytes === 0 ? length : lengthBytes === 2 ? 126 : 127);
  if (lengthBytes === 2) {
    head.writeUInt16BE(length, 2);
  } else if (lengthBytes === 8) {
    head.writeBigUInt64BE(BigInt(length), 2);
  }
  if (!mask) {
    return Buffer.concat([head, payload]);
  }
  const key = randomBytes(4);
  key.copy(head, 2 + lengthBytes);
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) {
    masked[i]! ^= key[i & 3]!;
  }
  return Buffer.concat([head, masked]);
}

interface WebSocketOptions {
  /** Whether this end is the client, which masks what it sends and reads frames unmasked. */
  client?: boolean;
  /** The most it reads of one message, in bytes; a larger one closes the connection (1009). */
  maxMessageBytes: number;
  /** How often it pings the peer, in ms, and closes the connection if no pong came since the last. 0: never. */
  pingIntervalMs?: number;
}

export interface WebSocketConnection {
  /** Sends one text message; nothing once the connection is closing. */
  send(text: string): void;
  /** Starts the closing handshake with `code` and `reason`, then ends the socket. */
  close(code: number, reason: string): void;
  /** Each text message. */
  onMessage: (text: string) => void;
  /** Once, when the connection is over, with the peer's code and reason, or 1006 for none. */
  onClose: (code: number, reason: string) => void;
  readonly closed: boolean;
}

/** A connection over `socket`, whose handshake is done, with `head`, the bytes already read after it. */
export function webSocket(socket: Duplex, head: Buffer, { client = false, maxMessageBytes, pingIntervalMs = 0 }: WebSocketOptions): WebSocketConnection {
  let buffered = head;
  let fragments: Buffer[] = [];
  let fragmentsBytes = 0;
  let firstOpcode: number = Opcode.Text;
  let closing = false;
  // The close frame this end sent, which ends the connection if the peer's never comes
  let sent: { code: number; reason: string } | undefined;
  let over = false;
  let ponged = true;
  const decoder = new TextDecoder('utf-8', { fatal: true });

  const write = (opcode: number, payload: Buffer) => {
    if (!socket.destroyed) {
      socket.write(encodeFrame(opcode, payload, client));
    }
  };

  const finish = (code: number, reason: string) => {
    if (over) {
      return;
    }
    over = true;
    clearInterval(pinger);
    socket.destroy();
    connection.onClose(code, reason);
  };

  const close = (code: number, reason: string) => {
    if (closing || over) {
      return;
    }
    closing = true;
    sent = { code, reason };
    const text = Buffer.from(reason, 'utf8').subarray(0, 123);
    const payload = Buffer.alloc(2 + text.length);
    payload.writeUInt16BE(code, 0);
    text.copy(payload, 2);
    write(Opcode.Close, payload);
    // The server ends the TCP connection once its close frame is out; a client waits for the peer's
    if (client) {
      setTimeout(() => finish(code, reason), 1000).unref();
    } else {
      socket.end();
    }
  };

  const message = (opcode: number, payload: Buffer) => {
    if (opcode === Opcode.Binary) {
      return close(CloseCode.UNSUPPORTED, 'Only text messages');
    }
    let text: string;
    try {
      text = decoder.decode(payload);
    } catch {
      return close(CloseCode.INVALID_DATA, 'A message is not UTF-8');
    }
    connection.onMessage(text);
  };

  const frame = (fin: boolean, opcode: number, payload: Buffer) => {
    if (opcode >= Opcode.Close) {
      if (!fin || payload.length > 125) {
        return close(CloseCode.PROTOCOL_ERROR, 'A control frame is fragmented or too long');
      }
      if (opcode === Opcode.Ping) {
        return write(Opcode.Pong, payload);
      }
      if (opcode === Opcode.Pong) {
        ponged = true;
        return;
      }
      if (opcode === Opcode.Close) {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : CloseCode.NO_STATUS;
        const reason = payload.subarray(2).toString('utf8');
        if (!closing) {
          // Echo the peer's code, as the closing handshake asks
          closing = true;
          write(Opcode.Close, payload.subarray(0, 2));
        }
        socket.end();
        return finish(code, reason);
      }
      return close(CloseCode.PROTOCOL_ERROR, 'An unknown control frame');
    }
    if (closing) {
      // Data after this end's close frame
      return;
    }
    if (opcode === Opcode.Continuation ? fragments.length === 0 : fragments.length > 0 || (opcode !== Opcode.Text && opcode !== Opcode.Binary)) {
      return close(CloseCode.PROTOCOL_ERROR, 'An unexpected frame');
    }
    fragments.push(payload);
    fragmentsBytes += payload.length;
    if (fragmentsBytes > maxMessageBytes) {
      return close(CloseCode.TOO_BIG, 'A message is too large');
    }
    if (fin) {
      const whole = fragments.length === 1 ? fragments[0]! : Buffer.concat(fragments);
      const first = opcode === Opcode.Continuation ? firstOpcode : opcode;
      fragments = [];
      fragmentsBytes = 0;
      message(first, whole);
    } else if (opcode !== Opcode.Continuation) {
      firstOpcode = opcode;
    }
  };

  // Reads every whole frame in what's buffered
  const read = () => {
    while (!over) {
      if (buffered.length < 2) {
        return;
      }
      const [b0, b1] = [buffered[0]!, buffered[1]!];
      if ((b0 & 0x70) !== 0) {
        return close(CloseCode.PROTOCOL_ERROR, 'No extension is spoken');
      }
      const masked = (b1 & 0x80) !== 0;
      if (masked === client) {
        return close(CloseCode.PROTOCOL_ERROR, client ? 'A server frame is masked' : 'A client frame is not masked');
      }
      let length = b1 & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (buffered.length < 4) {
          return;
        }
        length = buffered.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (buffered.length < 10) {
          return;
        }
        const long = buffered.readBigUInt64BE(2);
        if (long > BigInt(maxMessageBytes)) {
          return close(CloseCode.TOO_BIG, 'A message is too large');
        }
        length = Number(long);
        offset = 10;
      }
      if (length > maxMessageBytes) {
        return close(CloseCode.TOO_BIG, 'A message is too large');
      }
      const end = offset + (masked ? 4 : 0) + length;
      if (buffered.length < end) {
        return;
      }
      const payload = Buffer.from(buffered.subarray(end - length, end));
      if (masked) {
        const key = buffered.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) {
          payload[i]! ^= key[i & 3]!;
        }
      }
      buffered = buffered.subarray(end);
      frame((b0 & 0x80) !== 0, b0 & 0x0f, payload);
    }
  };

  socket.on('data', (chunk: Buffer) => {
    buffered = buffered.length === 0 ? chunk : Buffer.concat([buffered, chunk]);
    read();
  });
  // An HTTP server's sockets stay half open when the peer ends its side, so the end is the close
  socket.on('end', () => finish(sent?.code ?? CloseCode.ABNORMAL, sent?.reason ?? ''));
  socket.on('close', () => finish(sent?.code ?? CloseCode.ABNORMAL, sent?.reason ?? ''));
  socket.on('error', () => finish(sent?.code ?? CloseCode.ABNORMAL, sent?.reason ?? ''));

  const pinger = pingIntervalMs > 0
    ? setInterval(() => {
      if (!ponged) {
        return finish(CloseCode.ABNORMAL, 'No pong');
      }
      ponged = false;
      write(Opcode.Ping, Buffer.alloc(0));
    }, pingIntervalMs)
    : undefined;
  pinger?.unref();

  const connection: WebSocketConnection = {
    send: (text) => {
      if (!closing && !over) {
        write(Opcode.Text, Buffer.from(text, 'utf8'));
      }
    },
    close,
    onMessage: () => {},
    onClose: () => {},
    get closed() {
      return closing || over;
    },
  };
  // What came with the handshake
  queueMicrotask(read);
  return connection;
}
