// A package file's bytes: a gzipped tarball in ustar's format, read, and written as `npm pack` writes one.

import { invalid, messageOf, WidgetPackageError } from './errors.ts';
import { MAX_UNPACKED_BYTES } from './limits.ts';

const BLOCK = 512;
/** The folder `npm pack` puts a package's files in. */
export const NPM_ROOT = 'package/';
/** The time `npm pack` gives every file, so the same package gives the same tarball: 1985-10-26T08:15:00Z. */
const NPM_MTIME = 499162500;

// The regular files of a tarball, by path, without a leading `./`. A pax header's or a GNU long
// name's path replaces the next file's. Folders, links and other entries are left out.
export function readTar(tar: Uint8Array): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  let longName: string | undefined;
  let offset = 0;
  let ended = false;
  while (offset + BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + BLOCK);
    if (header.every((byte) => byte === 0)) {
      ended = true;
      break;
    }
    if (checksum(header) !== octal(header, 148, 8)) {
      throw invalid('the tarball is damaged: a header\'s checksum is wrong');
    }
    const size = octal(header, 124, 12);
    const start = offset + BLOCK;
    if (size === undefined || start + size > tar.length) {
      throw invalid('the tarball is damaged: it ends inside a file');
    }
    const data = tar.subarray(start, start + size);
    offset = start + Math.ceil(size / BLOCK) * BLOCK;
    const type = String.fromCharCode(header[156]!);
    if (type === 'x') {
      longName = paxPath(data) ?? longName;
    } else if (type === 'L') {
      longName = cString(data, 0, data.length);
    } else if (type !== 'g') {
      const name = (longName ?? ustarName(header)).replace(/^(\.\/)+/, '');
      longName = undefined;
      if (type === '0' || type === '\0' || type === '7') {
        if (files.has(name)) {
          throw invalid(`the tarball holds ${name} twice`);
        }
        files.set(name, data);
      }
    }
  }
  if (!ended && offset < tar.length) {
    throw invalid('the tarball is damaged: it ends inside a header');
  }
  return files;
}

// A tarball of the files, under `root`, in ustar's format, with fixed times, owners and modes
export function writeTar(files: Map<string, Uint8Array>, root: string): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const [path, data] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const header = new Uint8Array(BLOCK);
    const name = `${root}${path}`;
    const split = splitName(name);
    putString(header, 0, 100, split.name);
    putString(header, 100, 8, '0000644 ');
    putString(header, 108, 8, '0000000 ');
    putString(header, 116, 8, '0000000 ');
    putString(header, 124, 12, `${data.length.toString(8).padStart(11, '0')} `);
    putString(header, 136, 12, `${NPM_MTIME.toString(8).padStart(11, '0')} `);
    putString(header, 148, 8, '        ');
    header[156] = '0'.charCodeAt(0);
    putString(header, 257, 6, 'ustar\0');
    putString(header, 263, 2, '00');
    putString(header, 345, 155, split.prefix);
    putString(header, 148, 8, `${checksum(header).toString(8).padStart(6, '0')}\0 `);
    parts.push(header, data, new Uint8Array((BLOCK - (data.length % BLOCK)) % BLOCK));
  }
  parts.push(new Uint8Array(BLOCK * 2));
  return concat(parts);
}

// A path as ustar's name and prefix, which hold 100 and 155 bytes
function splitName(path: string): { name: string; prefix: string } {
  if (utf8Length(path) <= 100) {
    return { name: path, prefix: '' };
  }
  for (let i = path.lastIndexOf('/'); i > 0; i = path.lastIndexOf('/', i - 1)) {
    const prefix = path.slice(0, i);
    const name = path.slice(i + 1);
    if (utf8Length(prefix) <= 155 && utf8Length(name) <= 100) {
      return { name, prefix };
    }
  }
  throw invalid(`${path} is too long a path for a package`);
}

// The sum of a header's bytes, with its checksum's field as spaces
function checksum(header: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) {
    sum += i >= 148 && i < 156 ? 0x20 : header[i]!;
  }
  return sum;
}

// An octal number field, or undefined for one that isn't, such as base-256's for a huge size
function octal(header: Uint8Array, start: number, length: number): number | undefined {
  const text = cString(header, start, length).trim();
  return /^[0-7]+$/.test(text) ? parseInt(text, 8) : text === '' ? 0 : undefined;
}

function ustarName(header: Uint8Array): string {
  const name = cString(header, 0, 100);
  const prefix = cString(header, 257, 5) === 'ustar' ? cString(header, 345, 155) : '';
  return prefix === '' ? name : `${prefix}/${name}`;
}

// A pax header's path, from its `<length> <key>=<value>\n` records
function paxPath(data: Uint8Array): string | undefined {
  const text = new TextDecoder().decode(data);
  let path: string | undefined;
  for (let i = 0; i < text.length;) {
    const space = text.indexOf(' ', i);
    const length = parseInt(text.slice(i, space), 10);
    if (space < 0 || !(length > 0)) {
      throw invalid('the tarball is damaged: a pax header is malformed');
    }
    const record = text.slice(space + 1, i + length - 1);
    if (record.startsWith('path=')) {
      path = record.slice('path='.length);
    }
    i += length;
  }
  return path;
}

function cString(bytes: Uint8Array, start: number, length: number): string {
  const field = bytes.subarray(start, start + length);
  const end = field.indexOf(0);
  return new TextDecoder().decode(end < 0 ? field : field.subarray(0, end));
}

function putString(header: Uint8Array, start: number, length: number, text: string): void {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > length) {
    throw invalid(`${text} doesn't fit a tarball's header`);
  }
  header.set(bytes, start);
}

const utf8Length = (text: string): number => new TextEncoder().encode(text).length;

// ** gzip ** //

// The bytes a gzipped file holds, refusing to unzip more than MAX_UNPACKED_BYTES
export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  try {
    return await readAll(streamOf(bytes).pipeThrough(new DecompressionStream('gzip')), MAX_UNPACKED_BYTES);
  } catch (err) {
    throw err instanceof WidgetPackageError ? err : invalid(`the package isn't a gzipped tarball: ${messageOf(err)}`);
  }
}

export const gzip = (bytes: Uint8Array): Promise<Uint8Array> => readAll(streamOf(bytes).pipeThrough(new CompressionStream('gzip')));

// A stream of the bytes, without Blob, whose stream() some test environments lack
const streamOf = (bytes: Uint8Array): ReadableStream<Uint8Array<ArrayBuffer>> =>
  new ReadableStream({
    start(controller) {
      controller.enqueue(bytes as Uint8Array<ArrayBuffer>);
      controller.close();
    },
  });

// What a stream gives, refusing more than `limit` bytes
async function readAll(stream: ReadableStream<Uint8Array>, limit = Infinity): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return concat(chunks);
    }
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw invalid(`the package unzips into more than the ${limit} bytes a package may hold`);
    }
    chunks.push(value);
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
