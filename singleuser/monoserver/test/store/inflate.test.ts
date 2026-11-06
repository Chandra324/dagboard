// zlib's inflate for the packs git servers send, against Node's own deflate: each kind of
// block, the end of a stream among other bytes, and the streams it refuses.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { inflate } from '../../src/store/repo/inflate.ts';

const encoder = new TextEncoder();
const text = Array.from({ length: 2000 }, (_, i) => `${i},${(i * 37) % 101},row ${i % 17}\n`).join('');
// Bytes that don't repeat, which deflate stores or codes with few matches
const noise = Uint8Array.from({ length: 70000 }, (_, i) => (i * 2654435761) >>> 24);

function rejection(run: () => unknown): RpcError {
  try {
    run();
  } catch (err) {
    expect(err).toBeInstanceOf(RpcError);
    return err as RpcError;
  }
  return expect.unreachable('it should have thrown') as never;
}

describe('inflate', () => {
  for (const [name, bytes, level] of [
    ['stored blocks', noise, 0],
    ['fixed codes', encoder.encode('abcabcabcabc, a short line'), 9],
    ['dynamic codes', encoder.encode(text), 9],
    ['noise at the fastest level', noise, 1],
    ['nothing', new Uint8Array(), 6],
  ] as const) {
    it(`reads ${name}, and says where the stream ends among the bytes after it`, () => {
      const stream = new Uint8Array(deflateSync(bytes, { level }));
      const among = new Uint8Array([7, 7, 7, ...stream, 1, 2, 3]);

      const read = inflate(among, 3, bytes.length, 'the test');

      expect(read.bytes).toEqual(new Uint8Array(bytes));
      expect(read.end).toBe(3 + stream.length);
    });
  }

  it("refuses a stream that isn't the size it says, whose Adler-32 isn't its bytes', that ends early, or isn't zlib's", () => {
    const stream = new Uint8Array(deflateSync(encoder.encode(text)));
    expect(rejection(() => inflate(stream, 0, text.length - 1, 'the test')).code).toBe(Code.INVALID_ARGUMENT);
    expect(rejection(() => inflate(stream, 0, text.length + 1, 'the test')).code).toBe(Code.INVALID_ARGUMENT);
    const wrongSum = stream.slice();
    wrongSum[wrongSum.length - 1]! ^= 1;
    expect(rejection(() => inflate(wrongSum, 0, text.length, 'the test')).message).toMatch(/Adler-32/);
    expect(rejection(() => inflate(stream.subarray(0, stream.length / 2), 0, text.length, 'the test')).code).toBe(Code.INVALID_ARGUMENT);
    expect(rejection(() => inflate(encoder.encode('PACK'), 0, 4, 'the test')).message).toMatch(/no zlib header/);
  });
});
