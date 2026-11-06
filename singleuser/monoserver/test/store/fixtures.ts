// What the store, the registry and the runtime hosts need to run mq-init's fixtures without
// Pyodide: a store over an in-memory IndexedDB or the driver given, a fake host with what
// faasd-worker answered for the bricks mq-init saves and checks, and the examples library's math
// bricks. Also the fixtures whose answer differs here by design, with or without Pyodide.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import { ADMIN, DEFAULT_FIXTURES, loadFixture, requestFiles } from '@microquant/conformance';
import { Code, RpcError, type RpcStatus } from '@microquant/contracts/rpc';
import { FunctionInfoSchema, FunctionMetadataSchema, type FunctionMetadata } from '@microquant/contracts/shared/faasd';
import type { LibraryBrick } from '../../src/registry/index.ts';
import type { RouterOptions } from '../../src/router.ts';
import { ObjectStore, type StorageDriver } from '../../src/store/index.ts';
import { FakeHost } from '../hosts/fake-host.ts';

/** The runtime that mq-init's bricks name: multi-user's, which the fake host stands in for. */
export const MQ_INIT_RUNTIME = 'test.shared/examples';

/** The router's options for mq-init's fixtures, with a new, empty store, over `driver` if given. */
export function mqInitServices(driver?: StorageDriver): Required<Pick<RouterOptions, 'store' | 'hosts' | 'library'>> {
  // mq-init saves as admin, so sos records admin as the author
  const store = new ObjectStore({ driver, indexedDB: new IDBFactory(), name: 'mq-init', author: ADMIN.email, persist: async () => true });
  return { store, hosts: new Map([[MQ_INIT_RUNTIME, mqInitHost()]]), library: sampleLibrary() };
}

type Saved = { function_code?: { code?: string; function_id?: string }; functionCode?: { code?: string; functionId?: string } };

/**
 * A fake host with what faasd-worker answered in the fixtures that recorded it: the metadata it
 * extracted from each brick mq-init saves, and the syntax errors it found, which are INTERNAL. It
 * runs the echo brick that fixture 42 computes, `_private/org.test.echo`.
 */
export function mqInitHost(): FakeHost {
  const metadata = new Map<string, JsonValue>();
  const syntaxErrors = new Map<string, RpcStatus>();
  let echo = '';
  for (const file of requestFiles(DEFAULT_FIXTURES)) {
    const fixture = loadFixture(DEFAULT_FIXTURES, file);
    const error = fixture.error as RpcStatus | undefined;
    if (fixture.method === 'mq.faasd.FunctionService/ValidateSyntax' && error?.code === Code.INTERNAL) {
      syntaxErrors.set((fixture.request as { code: string }).code, error);
    }
    if (fixture.method === 'mq.faasd.FunctionService/SaveTmpFunction' && fixture.response !== undefined) {
      const request = fixture.request as Saved;
      const code = request.function_code?.code ?? request.functionCode?.code ?? '';
      metadata.set(code, fixture.response as JsonValue);
      if ((request.function_code?.function_id ?? request.functionCode?.functionId) === '_private/org.test.echo') {
        echo = code;
      }
    }
  }
  return new FakeHost({
    metadata: (code): FunctionMetadata => {
      const recorded = metadata.get(code);
      if (recorded === undefined) {
        throw new RpcError(Code.INVALID_ARGUMENT, 'no recorded metadata for this code');
      }
      return fromJson(FunctionMetadataSchema, recorded, { ignoreUnknownFields: true });
    },
    syntax: (code) => {
      const error = syntaxErrors.get(code);
      if (error !== undefined) {
        throw new RpcError(error.code, error.message);
      }
    },
    // def handle(message: str) -> str: return message
    code: {
      [echo]: (inputs) => ({ union: { case: 'outputs', value: { items: inputs?.items.filter((i) => i.name === 'message').map(({ value }) => ({ name: '', value })) } } }),
    },
  });
}

type Listed = { items: Record<string, JsonValue> };
type Got = { metadata: JsonValue; code: string };

// The examples library's math bricks, as fixtures 56 and 61 recorded them, under
// single-user's ids
export function sampleLibrary(): LibraryBrick[] {
  const fixture = (n: string) => loadFixture(DEFAULT_FIXTURES, requestFiles(DEFAULT_FIXTURES).find((f) => f.startsWith(`${n}.req.`))!).response;
  const sqrt = fixture('61') as Got;
  const runtimeEnvId = (sqrt.metadata as { runtimeEnvId: JsonValue }).runtimeEnvId;
  const listed = Object.entries((fixture('56') as Listed).items).map(([id, metadata]) => ({
    path: id.slice(id.lastIndexOf('/') + 1),
    info: fromJson(FunctionInfoSchema, { metadata: { ...(metadata as object), runtimeEnvId }, code: '' }),
  }));
  return [
    { path: 'math.sqrt', info: fromJson(FunctionInfoSchema, sqrt) },
    ...listed.filter(({ path }) => path !== 'math.sqrt'),
  ].map((brick) => ({ library: 'examples', package: 'examples', ...brick }));
}

/** The object-store and function fixtures whose answer differs here, why, and how the runner reports it. */
export const DIFFERENT: Record<string, { why: string; failure: RegExp }> = {
  '43': {
    why: 'library bricks are _root.lib/<library>/<module.path> here, so test.shared/examples/math.square is _root.lib/examples/math.square',
    failure: /"code":5/,
  },
  '55': {
    why: "the edition has one workspace, so test's _private bucket lists every dagboard saved so far, nine from 45 to 53",
    failure: /\$\.items: 9 items, expected 0/,
  },
  '56': {
    why: 'library bricks are _root.lib/<library>/<module.path> here, so the math examples are _root.lib/examples/math.*',
    failure: /\$\.items\["test\.shared\/examples\/math\.power"\]: missing/,
  },
  '61': {
    why: 'library bricks are _root.lib/<library>/<module.path> here, so test.shared/examples/math.sqrt is _root.lib/examples/math.sqrt',
    failure: /"code":5/,
  },
};
