// What the repo layout's files share in how they're written and read: text in UTF-8, messages in
// protojson with where they were read in their errors, ids as the object store keeps them, a
// runtime's id as its ref, and the layout's errors from @microquant/contracts/repo-layout as
// INVALID_ARGUMENT.

import { fromJson, type DescMessage, type JsonValue, type MessageShape } from '@bufbuild/protobuf';
import { refOfText, refText, type Ref } from '@microquant/contracts/names';
import { RepoLayoutError } from '@microquant/contracts/repo-layout';
import type { RuntimeEnvironmentId } from '@microquant/contracts/shared/runtime';
import { messageOf } from '../../errors.ts';
import { invalid } from '../files.ts';

/** Text in UTF-8, as it is: a byte order mark stays, so code reads back byte for byte. Throws INVALID_ARGUMENT for bytes that aren't UTF-8. */
export function decode(path: string, bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (err) {
    throw invalid(`${path} isn't UTF-8 text: ${messageOf(err)}`);
  }
}

/** The message `json` holds, unknown fields left out. Throws INVALID_ARGUMENT, after `where`, for JSON that isn't one. */
export function readMessage<Desc extends DescMessage>(schema: Desc, json: JsonValue | undefined, where: string): MessageShape<Desc> {
  try {
    return fromJson(schema, json ?? {}, { ignoreUnknownFields: true });
  } catch (err) {
    throw invalid(`${where}: ${messageOf(err)}`);
  }
}

/** What `read` answers, throwing INVALID_ARGUMENT for a RepoLayoutError, its message after `prefix`. */
export function layoutError<T>(read: () => T, prefix = ''): T {
  try {
    return read();
  } catch (err) {
    throw err instanceof RepoLayoutError ? invalid(`${prefix}${err.message}`) : err;
  }
}

/** Ids the object store keeps as they are, as format 1's: a dagboard's title is its id. */
export function checkId(id: string, where: string): void {
  if (id === '' || id !== id.replace(/^ +| +$/g, '') || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(id)) {
    throw invalid(`${where}: an id must be non-empty, well-formed Unicode, without spaces at its ends: ${JSON.stringify(id)}`);
  }
}

/** A runtime's id as files name it from format 3 on: its ref, such as `microquant/pyodide`. */
export const runtimeRef = ({ org, bucket, name }: RuntimeEnvironmentId): string => refText({ kind: 'function', org, bucket, name });

/**
 * `json` with the runtime id at `key` as protojson has it, `{org, bucket, name}`, from either
 * form. Throws INVALID_ARGUMENT for a ref that isn't a runtime's.
 */
export function withRuntimeIds(json: Record<string, JsonValue>, key: string, where: string): Record<string, JsonValue> {
  const id = json[key];
  if (typeof id !== 'string') {
    return json;
  }
  let ref: Ref | undefined;
  try {
    ref = refOfText(id, 'function');
  } catch {
    // Said below
  }
  if (ref === undefined || ref.environment !== undefined) {
    throw invalid(`${where}: ${JSON.stringify(id)} isn't a runtime's ref`);
  }
  return { ...json, [key]: { org: ref.org, bucket: ref.bucket, name: ref.name } };
}
