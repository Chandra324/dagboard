import { describe, expect, it } from 'vitest';
import { hex, sameBytes } from '../src/bytes.ts';
import { messageOf } from '../src/errors.ts';
import { isObject } from '../src/json.ts';
import { bytesOf, type FileHandle } from '../src/store/folder/handles.ts';

describe('the shared helpers', () => {
  it('tells a JSON object from the other JSON values', () => {
    expect(isObject({})).toBe(true);
    expect(isObject({ a: [1] })).toBe(true);
    for (const value of [null, undefined, [], [{}], 'a', 1, true]) {
      expect(isObject(value)).toBe(false);
    }
  });

  it('compares bytes', () => {
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true);
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false);
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2, 0]))).toBe(false);
    expect(sameBytes(new Uint8Array(), new Uint8Array())).toBe(true);
  });

  it('writes bytes in lowercase hex', () => {
    expect(hex(new Uint8Array([0, 10, 255]))).toBe('000aff');
    expect(hex(new Uint8Array())).toBe('');
  });

  it("gives an error's message, or any other value as text", () => {
    expect(messageOf(new TypeError('bad type'))).toBe('bad type');
    expect(messageOf('plain')).toBe('plain');
    expect(messageOf(42)).toBe('42');
    expect(messageOf(undefined)).toBe('undefined');
  });

  it("reads a file handle's bytes", async () => {
    const body = new Uint8Array([104, 105]);
    const handle = { getFile: async () => ({ lastModified: 0, size: body.length, arrayBuffer: async () => body.slice().buffer }) } as unknown as FileHandle;
    expect(await bytesOf(handle)).toEqual(body);
  });
});
