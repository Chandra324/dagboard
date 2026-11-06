// How a bundle's files are written so that the same contents always give the same bytes:
// a zip with its entries in path order, each with the same timestamp and compression,
// JSON with its keys sorted and a fixed layout, and file names taken from ids reversibly.

import { unzipSync, zipSync, type Zippable } from 'fflate';
import type { JsonValue } from '@bufbuild/protobuf';
import { base64Encode } from '@bufbuild/protobuf/wire';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { messageOf } from '../errors.ts';

/** A zip of the files, by path, with their entries in path order, each stamped 1980-01-01 00:00. */
export function zip(files: Map<string, Uint8Array>): Uint8Array {
  // The earliest time a zip entry can have. fflate writes it in local fields, so it's built from
  // them, in the time zone of the moment, and every time zone writes the same bytes.
  const mtime = new Date(1980, 0, 1);
  const entries: Zippable = {};
  for (const path of [...files.keys()].sort(compare)) {
    entries[path] = [files.get(path)!, { level: 6, mtime }];
  }
  return zipSync(entries);
}

/**
 * The files of a zip, by path, without its folders. `only` picks the files to inflate, by path.
 * A backslash in an entry's name is read as `/`: zip paths use `/`, but some archivers write Windows'
 * separator, such as Compress-Archive in Windows PowerShell 5.1. Throws INVALID_ARGUMENT for bytes
 * that aren't a zip.
 */
export function unzip(bytes: Uint8Array, only: (path: string) => boolean = () => true): Map<string, Uint8Array> {
  const pathOf = (name: string) => name.replaceAll('\\', '/');
  try {
    const files = unzipSync(bytes, { filter: ({ name }) => !pathOf(name).endsWith('/') && only(pathOf(name)) });
    return new Map(Object.entries(files).map(([name, file]) => [pathOf(name), file]));
  } catch (err) {
    throw invalid(`the bundle isn't a zip that can be read: ${messageOf(err)}`);
  }
}

/** JSON with every object's keys sorted, indented by two spaces, and a final newline, in UTF-8. */
export function canonicalJson(value: JsonValue): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(sorted(value), null, 2)}\n`);
}

/** A JSON file's value. Throws INVALID_ARGUMENT, naming the file, when it isn't UTF-8 JSON. */
export function parseJson(path: string, bytes: Uint8Array): JsonValue {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as JsonValue;
  } catch (err) {
    throw invalid(`${path} isn't JSON: ${messageOf(err)}`);
  }
}

export { fileName } from '@microquant/contracts/repo-layout';

export const idOfFileName = (name: string): string => decodeURIComponent(name);

/** The SHA-256 of the bytes, in base64. */
export async function sha256(bytes: Uint8Array): Promise<string> {
  return base64Encode(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)));
}

/** Orders strings by UTF-16 code unit, as Array.prototype.sort does. */
export const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const invalid = (text: string): RpcError => new RpcError(Code.INVALID_ARGUMENT, text);


// An object's keys come out in the order they went in, apart from integer keys, which always
// come first in ascending order: so sorted keys give one order however the object was built
function sorted(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(sorted);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort(compare).map((key) => [key, sorted(value[key])]));
  }
  return value;
}
