// The function registry, over the object store in an in-memory IndexedDB, with a fake metadata
// extractor for temporary bricks, and a sample library. library.test.ts reads a library from the
// file the app's build writes.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { create, fromJson } from '@bufbuild/protobuf';
import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  FunctionCodeSchema, FunctionInfoSchema, FunctionMetadataSchema, type ExtractTmpFnMetadataRequest, type FunctionInfoJson,
} from '@microquant/contracts/shared/faasd';
import { RuntimeEnvironmentIdSchema, type RuntimeEnvironmentId } from '@microquant/contracts/shared/runtime';
import { afterEach, describe, expect, it } from 'vitest';
import { brickId, FunctionRegistry, FunctionRegistryService, type LibraryBrick, type MetadataExtractor } from '../../src/registry/index.ts';
import { ObjectStore } from '../../src/store/index.ts';

const PYTHON = create(RuntimeEnvironmentIdSchema, { org: '_root', bucket: 'lib', name: 'python' });
const R = create(RuntimeEnvironmentIdSchema, { org: '_root', bucket: 'lib', name: 'r' });

const input = (name: string, fixture?: number) => ({
  name, spec: { dataType: { scalar: 'FLOAT' }, ...(fixture === undefined ? {} : { fixture: { scalar: { float: fixture } } }) },
});
const float = [{ name: '', dataType: { scalar: 'FLOAT' } }];

// Reads `def handle(<names>)`, or fails as a runtime's syntax check would
class FakeHost implements MetadataExtractor {
  readonly calls: { runtime: RuntimeEnvironmentId; request: ExtractTmpFnMetadataRequest }[] = [];

  async extractMetadata(runtime: RuntimeEnvironmentId, request: ExtractTmpFnMetadataRequest) {
    this.calls.push({ runtime, request });
    const args = /^def handle\(([^)]*)\)/.exec(request.code)?.[1];
    if (args === undefined) {
      throw new RpcError(Code.INVALID_ARGUMENT, 'SyntaxError at line 1');
    }
    if (args === 'crash') {
      throw new Error('the host stopped');
    }
    return fromJson(FunctionMetadataSchema, { inputs: args.split(',').filter(Boolean).map((a) => input(a.trim(), 1)), outputs: float, doc: 'a doc' });
  }
}

const library: LibraryBrick[] = [
  {
    library: 'examples', package: 'examples', path: 'math.sqrt',
    info: fromJson(FunctionInfoSchema, { metadata: { inputs: [input('x', 16)], outputs: float, runtimeEnvId: { org: '_root', bucket: 'lib', name: 'python' } }, code: 'sqrt' }),
  },
  {
    library: 'examples', package: 'examples', path: 'math.square',
    info: fromJson(FunctionInfoSchema, { metadata: { inputs: [input('x')], outputs: float, runtimeEnvId: { org: '_root', bucket: 'lib', name: 'python' } }, code: 'square' }),
  },
  {
    library: 'stats', package: 'rstats', path: 'lm',
    info: fromJson(FunctionInfoSchema, { metadata: { inputs: [input('y')], outputs: float, runtimeEnvId: { org: '_root', bucket: 'lib', name: 'r' } }, code: 'lm' }),
  },
];

const stores: ObjectStore[] = [];
afterEach(() => stores.splice(0).forEach((store) => store.close()));

function setup() {
  const store = new ObjectStore({ indexedDB: new IDBFactory(), name: 'test', persist: async () => true });
  stores.push(store);
  const host = new FakeHost();
  const registry = new FunctionRegistry({ store, extractor: host, library });
  return { store, host, registry };
}

const code = (functionId: string, source: string, runtimeEnvId: RuntimeEnvironmentId = PYTHON) =>
  create(FunctionCodeSchema, { functionId, code: source, runtimeEnvId });

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

describe('temporary bricks', () => {
  it('are saved with the metadata their runtime extracts and their runtime id', async () => {
    const { store, host, registry } = setup();
    const metadata = await registry.saveTemporary(code('_private/double', 'def handle(x)'));
    expect(host.calls).toEqual([{ runtime: PYTHON, request: expect.objectContaining({ code: 'def handle(x)' }) }]);
    expect(metadata.runtimeEnvId).toEqual(PYTHON);
    expect(metadata.inputs.map((i) => i.name)).toEqual(['x']);
    // As FunctionInfo objects in the store, as faasd-central keeps them in sos
    const { object } = await store.get('mq.faasd.FunctionInfo', 'double');
    expect(object).toMatchObject({ '@type': 'mq.faasd.FunctionInfo', code: 'def handle(x)', metadata: { runtimeEnvId: { name: 'python' } } });
  });

  it('come back with their code and metadata, fixtures included', async () => {
    const { registry } = setup();
    await registry.saveTemporary(code('_private/double', 'def handle(x)'));
    const info = await registry.get('_private/double');
    expect(info.code).toBe('def handle(x)');
    expect(info.metadata?.inputs[0].spec?.fixture).toBeDefined();
    expect(info.metadata?.runtimeEnvId).toEqual(PYTHON);
  });

  it('keep the runtime they were saved in, whatever its language', async () => {
    const { host, registry } = setup();
    await registry.saveTemporary(code('_private/fit', 'def handle(y)', R));
    expect(host.calls[0].runtime).toEqual(R);
    expect((await registry.get('_private/fit')).metadata?.runtimeEnvId).toEqual(R);
  });

  it('are replaced, unless the save disallows it', async () => {
    const { registry } = setup();
    await registry.saveTemporary(code('_private/f', 'def handle(x)'));
    const err = await rejection(registry.saveTemporary(code('_private/f', 'def handle(y)'), true));
    expect(err.code).toBe(Code.ABORTED);
    expect(err.message).toMatch(/^could not save function to Object Store: Object with id `f` already exists/);
    await registry.saveTemporary(code('_private/f', 'def handle(y)'));
    expect((await registry.get('_private/f')).code).toBe('def handle(y)');
  });

  it('pass on the runtime\'s refusal, and report a host that fails', async () => {
    const { registry } = setup();
    expect(await rejection(registry.saveTemporary(code('_private/f', 'oops')))).toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'SyntaxError at line 1' });
    expect(await rejection(registry.saveTemporary(code('_private/f', 'def handle(crash)'))))
      .toMatchObject({ code: Code.NOT_FOUND, message: 'could not retrieve meta data from worker: the host stopped' });
    expect((await rejection(registry.get('_private/f'))).code).toBe(Code.NOT_FOUND);
  });

  it('need a runtime id, and a _private id', async () => {
    const { registry } = setup();
    const noRuntime = create(FunctionCodeSchema, { functionId: '_private/f', code: 'def handle(x)' });
    expect((await rejection(registry.saveTemporary(noRuntime))).code).toBe(Code.INVALID_ARGUMENT);
    expect(await rejection(registry.saveTemporary(code('_root.lib/examples/f', 'def handle(x)'))))
      .toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'cannot save functions that exist within a repository' });
    expect((await rejection(registry.saveTemporary(code('acme.shared/f', 'def handle(x)')))).code).toBe(Code.NOT_FOUND);
  });

  it('need a name of Python identifiers joined by single dots, none of them a keyword', async () => {
    const { host, registry } = setup();
    for (const name of ['math.square', '_helper', 'f', 'match', 'Stats.mean_2']) {
      await registry.saveTemporary(code(`_private/${name}`, 'def handle(x)'));
      expect((await registry.get(`_private/${name}`)).code, name).toBe('def handle(x)');
    }
    host.calls.splice(0);
    for (const name of ['a..b', 'a.', 'a.1b', 'a.class', 'my brick', '', '.a', 'a-b', 'café', 'None']) {
      expect(await rejection(registry.saveTemporary(code(`_private/${name}`, 'def handle(x)'))), name).toMatchObject({
        code: Code.INVALID_ARGUMENT, message: expect.stringContaining(`${JSON.stringify(name)} isn't a brick name: names are Python identifiers`),
      });
    }
    // Refused before the runtime reads the code
    expect(host.calls).toEqual([]);
  });

  it('saved with another name before names were checked still open and are deleted', async () => {
    const { store, registry } = setup();
    await store.save({ type: 'mq.faasd.FunctionInfo', id: 'my brick', object: {
      '@type': 'mq.faasd.FunctionInfo', code: 'def handle(x)', metadata: { runtimeEnvId: { org: '_root', bucket: 'lib', name: 'python' } },
    } });
    expect((await registry.get('_private/my brick')).code).toBe('def handle(x)');
    expect(await registry.brick('_private/my brick')).toMatchObject({ kind: 'temporary', info: { code: 'def handle(x)' } });
    expect(Object.keys(await registry.list('', false))).toEqual(['_private/my brick']);
    await registry.deleteTemporary('_private/my brick');
    expect((await rejection(registry.get('_private/my brick'))).code).toBe(Code.NOT_FOUND);
  });

  it('are deleted, and one that isn\'t there is NOT_FOUND', async () => {
    const { registry } = setup();
    await registry.saveTemporary(code('_private/f', 'def handle(x)'));
    await registry.deleteTemporary('_private/f');
    expect(await rejection(registry.get('_private/f'))).toMatchObject({
      code: Code.NOT_FOUND, message: 'could not retrieve FunctionInfo from store: No id `f`',
    });
    expect(await rejection(registry.deleteTemporary('_private/f'))).toMatchObject({ code: Code.NOT_FOUND, message: "No objectId 'f'" });
    expect((await rejection(registry.deleteTemporary('_root.lib/examples/math.sqrt'))).code).toBe(Code.INVALID_ARGUMENT);
  });
});

describe('library bricks', () => {
  it('come back with their code and metadata, fixtures included', async () => {
    const { registry } = setup();
    const info = await registry.get('_root.lib/examples/math.sqrt');
    expect(info).toEqual(library[0].info);
    expect(await rejection(registry.get('_root.lib/examples/math.cube'))).toMatchObject({ code: Code.NOT_FOUND });
  });

  it('each need a runtime id', () => {
    const { store } = setup();
    const brick = { library: 'p', package: 'p', path: 'f', info: create(FunctionInfoSchema, { metadata: create(FunctionMetadataSchema), code: '' }) };
    expect(() => new FunctionRegistry({ store, extractor: new FakeHost(), library: [brick] })).toThrow('library brick _root.lib/p/f has no runtime id');
  });

  it('each have an id of their own', () => {
    const { store } = setup();
    expect(() => new FunctionRegistry({ store, extractor: new FakeHost(), library: [library[0], { ...library[0], package: 'other' }] }))
      .toThrow('library brick _root.lib/examples/math.sqrt is there twice');
  });

  it("run in their library's runtime, one per library", () => {
    const { store, registry } = setup();
    expect(registry.libraryRuntime('examples')).toEqual(PYTHON);
    expect(registry.libraryRuntime('stats')).toEqual(R);
    expect(registry.libraryRuntime('rstats')).toBeUndefined();
    const inR = { ...library[1], info: fromJson(FunctionInfoSchema, { metadata: { runtimeEnvId: { org: '_root', bucket: 'lib', name: 'r' } } }) };
    expect(() => new FunctionRegistry({ store, extractor: new FakeHost(), library: [library[0], inR] }))
      .toThrow('library brick _root.lib/examples/math.square has another runtime than the rest of examples');
  });
});

describe('library bricks in either form', () => {
  it('read by their short id, `<library>/<module.path>`, as by their stored id', async () => {
    const { registry } = setup();
    expect(await registry.get('examples/math.sqrt')).toEqual(await registry.get('_root.lib/examples/math.sqrt'));
    await expect(registry.brick('stats/lm')).resolves.toEqual({ kind: 'library', package: 'rstats', path: 'lm', info: library[2].info });
  });

  it("that the library doesn't have are missing in either form, with one message", async () => {
    const { registry } = setup();
    const stored = await rejection(registry.get('_root.lib/examples/math.cube'));
    const short = await rejection(registry.get('examples/math.cube'));
    expect(short).toMatchObject({ code: Code.NOT_FOUND, message: stored.message });
  });

  it('are listed by their stored ids still', async () => {
    const { registry } = setup();
    expect(Object.keys(await registry.list('.*', true)).sort()).toEqual(['_root.lib/examples/math.sqrt', '_root.lib/examples/math.square', '_root.lib/stats/lm']);
  });

  it("can't be saved or deleted in either form", async () => {
    const { registry } = setup();
    for (const id of ['_root.lib/examples/math.sqrt', 'examples/math.sqrt']) {
      expect(await rejection(registry.saveTemporary(code(id, 'def handle(x)'))), id)
        .toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'cannot save functions that exist within a repository' });
      expect(await rejection(registry.deleteTemporary(id)), id)
        .toMatchObject({ code: Code.INVALID_ARGUMENT, message: 'cannot delete functions that exist within a repository' });
    }
  });

  it("name no other library's brick: a short id of a library the app doesn't have is no id", async () => {
    const { registry } = setup();
    expect((await rejection(registry.get('other/math.sqrt'))).code).toBe(Code.INVALID_ARGUMENT);
    expect((await rejection(registry.get('rstats/lm'))).code).toBe(Code.INVALID_ARGUMENT);
  });
});

describe('bricks as their runtime runs them', () => {
  it('are a library brick by its package and module path, and a temporary one by its code', async () => {
    const { registry } = setup();
    await registry.saveTemporary(code('_private/double', 'def handle(x)'));
    await expect(registry.brick('_root.lib/stats/lm')).resolves.toEqual({ kind: 'library', package: 'rstats', path: 'lm', info: library[2].info });
    await expect(registry.brick('_private/double')).resolves.toMatchObject({ kind: 'temporary', info: { code: 'def handle(x)', metadata: { runtimeEnvId: PYTHON } } });
    expect(await rejection(registry.brick('_root.lib/stats/glm'))).toMatchObject({ code: Code.NOT_FOUND });
    expect(await rejection(registry.brick('_private/triple'))).toMatchObject({ code: Code.NOT_FOUND });
  });
});

describe('listing', () => {
  it('gives every temporary brick, and the library bricks whose name the query matches, without fixtures', async () => {
    const { registry } = setup();
    await registry.saveTemporary(code('_private/double', 'def handle(x)'));
    const items = await registry.list('^examples\\.', true);
    expect(Object.keys(items).sort()).toEqual(['_private/double', '_root.lib/examples/math.sqrt', '_root.lib/examples/math.square']);
    for (const metadata of Object.values(items)) {
      expect(metadata.inputs.every((i) => i.spec?.fixture === undefined)).toBe(true);
    }
    expect(Object.keys(await registry.list('.*', true)).sort())
      .toEqual(['_private/double', '_root.lib/examples/math.sqrt', '_root.lib/examples/math.square', '_root.lib/stats/lm']);
    // As faasd-worker matches a query that isn't a regex, on the library's name and not its package
    expect(Object.keys(await registry.list('stats.lm', false)).sort()).toEqual(['_private/double', '_root.lib/stats/lm']);
    expect(Object.keys(await registry.list('rstats.lm', false))).toEqual(['_private/double']);
    expect(Object.keys(await registry.list('stats', false))).toEqual(['_private/double']);
    expect((await rejection(registry.list('(', true))).code).toBe(Code.NOT_FOUND);
    // and fixtures stay in what get answers
    expect((await registry.get('_private/double')).metadata?.inputs[0].spec?.fixture).toBeDefined();
  });
});

describe('function ids', () => {
  it('follow faasd-central\'s grammar', async () => {
    const { registry } = setup();
    for (const id of ['', 'f', 'a/b/c/d', 'nodot/f', 'nodot/env/f']) {
      expect((await rejection(registry.get(id))).code, id).toBe(Code.INVALID_ARGUMENT);
    }
    expect(brickId('_root.lib/examples/math.sqrt')).toEqual({ kind: 'library', org: '_root', bucket: 'lib', environment: 'examples', path: 'math.sqrt' });
    expect(brickId('test.shared.more/env/f')).toEqual({ kind: 'library', org: 'test', bucket: 'shared.more', environment: 'env', path: 'f' });
    expect(brickId('_private/f')).toEqual({ kind: 'temporary', bucket: '_private', name: 'f' });
    expect(brickId('test.shared/f')).toEqual({ kind: 'temporary', bucket: 'test.shared', name: 'f' });
  });
});

describe('FunctionRegistryService', () => {
  it('serves the registry in the gateway\'s JSON, with proto or JSON field names', async () => {
    const { registry } = setup();
    const methods = new FunctionRegistryService(registry).methods();
    expect(Object.keys(methods).sort()).toEqual([
      'mq.faasd.FunctionService/DeleteTmpFunction', 'mq.faasd.FunctionService/DescribeCode', 'mq.faasd.FunctionService/GetFunction',
      'mq.faasd.FunctionService/ListFunctions', 'mq.faasd.FunctionService/SaveTmpFunction',
    ]);
    const saved = await methods['mq.faasd.FunctionService/SaveTmpFunction']({
      function_code: { function_id: '_private/f', code: 'def handle(x)', runtime_env_id: { org: '_root', bucket: 'lib', name: 'python' } },
    });
    expect(saved).toMatchObject({ doc: 'a doc', runtimeEnvId: { org: '_root', bucket: 'lib', name: 'python' }, codeHash: '' });
    const info = await methods['mq.faasd.FunctionService/GetFunction']({ functionId: '_private/f' }) as FunctionInfoJson;
    expect(info.code).toBe('def handle(x)');
    expect(info.metadata?.inputs?.[0]).toEqual({ name: 'x', spec: { dataType: { scalar: 'FLOAT' }, defaultValue: null, fixture: { scalar: { float: 1 } } } });
    const listed = await methods['mq.faasd.FunctionService/ListFunctions']({ org: '_root', query: '.*', queryIsRegex: true }) as { items: object };
    expect(Object.keys(listed.items)).toHaveLength(4);
    expect(await methods['mq.faasd.FunctionService/DeleteTmpFunction']({ function_id: '_private/f' })).toEqual({});
    expect((await rejection(methods['mq.faasd.FunctionService/GetFunction']({ functionId: 7 }))).code).toBe(Code.INVALID_ARGUMENT);
  });

  it("describes code that isn't saved as SaveTmpFunction would save it, in the runtime it names, and stores nothing", async () => {
    const { registry, host } = setup();
    const methods = new FunctionRegistryService(registry).methods();
    const describe = methods['mq.faasd.FunctionService/DescribeCode'];
    await expect(describe({ runtime_env_id: { org: '_root', bucket: 'lib', name: 'r' }, function_id: '_private/f', code: 'def handle(x, y)' }))
      .resolves.toMatchObject({
        inputs: [input('x', 1), input('y', 1)], outputs: float, doc: 'a doc', runtimeEnvId: { org: '_root', bucket: 'lib', name: 'r' }, codeHash: '',
      });
    expect(host.calls).toEqual([{ runtime: R, request: expect.objectContaining({ code: 'def handle(x, y)' }) }]);
    expect(await registry.temporaryBricks()).toEqual([]);

    // The runtime's error as it is, a failure as NOT_FOUND, and a request without a runtime
    expect(await rejection(describe({ runtimeEnvId: { org: '_root', bucket: 'lib', name: 'python' }, code: 'handle(' }))).toMatchObject({
      code: Code.INVALID_ARGUMENT, message: 'SyntaxError at line 1',
    });
    expect(await rejection(describe({ runtimeEnvId: { org: '_root', bucket: 'lib', name: 'python' }, code: 'def handle(crash)' }))).toMatchObject({
      code: Code.NOT_FOUND, message: 'could not retrieve meta data from worker: the host stopped',
    });
    expect(await rejection(describe({ code: 'def handle(x)' }))).toMatchObject({
      code: Code.INVALID_ARGUMENT, message: 'describing code needs its runtime_env_id',
    });
  });
});
