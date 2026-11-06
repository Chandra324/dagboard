// The workspace's bricks in the repo: the ids of the bricks it keeps, which of the package's
// modules are bricks, the `__init__.py` files that mark the package, and each brick's metadata
// file in `.dagboard/bricks/`.

import { fromJson, toJson, type JsonObject } from '@bufbuild/protobuf';
import { displayText } from '@microquant/contracts/names';
import { FunctionMetadataSchema, type FunctionMetadata } from '@microquant/contracts/shared/faasd';
import { isObject } from '../../json.ts';
import { canonicalJson, compare, invalid, parseJson, sha256 } from '../files.ts';
import { runtimeRef, withRuntimeIds } from './encoding.ts';
import { brickOfPath, INIT, modulePath } from './paths.ts';

/** A workspace brick's name: `<name>` of `_private/<name>`. Throws INVALID_ARGUMENT for another id. */
export function workspaceBrickName(id: string): string {
  if (!/^_private\/[^/]+$/.test(id)) {
    throw invalid(`${JSON.stringify(displayText(id))} isn't one of the workspace's bricks, which are your own`);
  }
  return id.slice('_private/'.length);
}

/**
 * Whether a module of the package is a brick, as bridge-core finds them: a `.py` file whose name
 * doesn't start with `_`, which isn't a test, `test_*.py` or `*_test.py`, and whose code defines
 * `handle()`. Other modules, such as helpers the bricks import, are the package's own.
 * @param path the module's path in the package, such as `txt/uppercase.py`
 */
export function isBrickFile(path: string, code: string): boolean {
  const name = path.split('/').at(-1)!.slice(0, -'.py'.length).toLowerCase();
  return brickOfPath(path) !== undefined && !name.startsWith('_') && !name.startsWith('test_') && !name.endsWith('_test')
    && /^def\s+handle\(.*\).*:/ms.test(code);
}

/** The package's `__init__.py` files: in its folder, and in each folder of it that holds a brick. */
export function initPaths(library: string, names: Iterable<string>): string[] {
  const paths = new Set([`${library}/${INIT}`]);
  for (const name of names) {
    const folders = modulePath(name).split('/').slice(0, -1);
    folders.forEach((_, i) => paths.add(`${library}/${folders.slice(0, i + 1).join('/')}/${INIT}`));
  }
  return [...paths].sort(compare);
}

/** A brick's metadata as `.dagboard/bricks/` keeps it, with the hash of the code its runtime read it from. */
export async function metadataFile(code: string, metadata: FunctionMetadata): Promise<Uint8Array> {
  const json = toJson(FunctionMetadataSchema, metadata) as JsonObject;
  return canonicalJson({
    code: await sha256(new TextEncoder().encode(code)),
    metadata: metadata.runtimeEnvId === undefined ? json : { ...json, runtimeEnvId: runtimeRef(metadata.runtimeEnvId) },
  });
}

/** The metadata in a brick's `.dagboard/bricks/` file, when it's of this code: else undefined, for its runtime to read again. */
export async function readMetadataFile(bytes: Uint8Array | undefined, code: string): Promise<FunctionMetadata | undefined> {
  if (bytes === undefined) {
    return undefined;
  }
  try {
    const json = parseJson('metadata', bytes);
    if (!isObject(json) || json.code !== (await sha256(new TextEncoder().encode(code))) || !isObject(json.metadata)) {
      return undefined;
    }
    const metadata = fromJson(FunctionMetadataSchema, withRuntimeIds(json.metadata, 'runtimeEnvId', 'metadata'), { ignoreUnknownFields: true });
    return metadata.runtimeEnvId === undefined ? undefined : metadata;
  } catch {
    return undefined;
  }
}
