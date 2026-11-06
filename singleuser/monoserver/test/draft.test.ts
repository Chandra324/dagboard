// Drafts of the workspace, called over a MessageChannel as the workspace's router is:
// a draft's saves, deletes and data files never reach the workspace, it sees another tab's saves,
// a brick saved in it runs on the workspace's hosts, with the draft's data files, and its
// dagboard's export, with the data files its bricks name, imports into the workspace.

import { fromJson } from '@bufbuild/protobuf';
import { EXPORT_BUNDLE, IMPORT_BUNDLE } from '@microquant/contracts/bundles';
import { Client, Code, RpcError, serve } from '@microquant/contracts/rpc';
import { ValueMapSchema } from '@microquant/contracts/shared/wire_types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeBundle } from '../src/bundles/index.ts';
import { unzip } from '../src/bundles/files.ts';
import { readRepo } from '../src/bundles/repo.ts';
import { createDraft, createRouter, type Draft, type Router, type RouterOptions } from '../src/router.ts';
import { ObjectStore } from '../src/store/index.ts';
import { brickMeta, t, v, vmJson } from './engine/builders.ts';
import { FakeHost, PYODIDE, type FakeRun } from './hosts/fake-host.ts';
import { MemoryDriver, MemoryStorage } from './store/memory-driver.ts';

const DAGBOARDS = { org: '_root', name: '_private', objectType: 'mq.dagboard.Dagboard' };
const DOUBLE = 'def handle(x: float) -> float:\n    return 2 * x\n';

let ports: MessagePort[] = [];
let closing: { close(): void }[] = [];

afterEach(() => {
  ports.forEach((p) => p.close());
  ports = [];
  closing.forEach((c) => c.close());
  closing = [];
});

function connect(router: Router): Client {
  const { port1, port2 } = new MessageChannel();
  ports.push(port1, port2);
  serve(port2, router);
  return new Client(port1);
}

const errorOf = (call: Promise<unknown>): Promise<RpcError> =>
  call.then(() => expect.unreachable('the call should have failed'), (e: unknown) => e as RpcError);

// The workspace's store, which asks for persistence through `persist`, and another tab's store on the same storage
function workspace() {
  const storage = new MemoryStorage();
  const persist = vi.fn(async () => true);
  const store = new ObjectStore({ driver: new MemoryDriver(storage), persist });
  const tab = new ObjectStore({ driver: new MemoryDriver(storage), persist: async () => true });
  closing.push(store, tab);
  return { store, tab, persist };
}

function draftOf(store: ObjectStore, options: Omit<RouterOptions, 'store'> = {}): { draft: Draft; client: Client } {
  const draft = createDraft(store, options);
  closing.push(draft);
  return { draft, client: connect(draft.router) };
}

const put = (client: Client, objectId: string, object: object = { '@type': 'mq.dagboard.Dagboard', tabs: [{ name: 'Main' }] }) =>
  client.unary('mq.object_store.SimpleObjectStore/PutObject', { bucket: DAGBOARDS, objectId, object });

const dagboardIds = async (client: Client): Promise<string[]> => {
  const { items } = await client.unary('mq.object_store.SimpleObjectStore/ListObjects', { bucket: DAGBOARDS }) as { items: { name: string }[] };
  return items.map(({ name }) => name);
};

// Doubles x, as DOUBLE says
const double: FakeRun = (inputs) => {
  const x = inputs?.items[0]?.value?.union;
  const value = x?.case === 'scalar' && x.value.union.case === 'float' ? x.value.union.value : NaN;
  return { union: { case: 'outputs', value: fromJson(ValueMapSchema, vmJson({ '': v.float(2 * value) })) } };
};

describe('a draft', () => {
  it("keeps its saves, deletes and data files, and the workspace never changes or asks to be kept", async () => {
    const { store, tab, persist } = workspace();
    const other = connect(createRouter({ store: tab }));
    await put(other, 'Kept');
    await put(other, 'Gone');
    await tab.write({ data: [{ path: 'prices.csv', bytes: new Uint8Array([1]) }] });
    const { client } = draftOf(store);

    await put(client, 'New');
    await client.unary('mq.object_store.SimpleObjectStore/DeleteObject', { bucket: DAGBOARDS, ref: { objectId: 'Gone' } });
    const data = writeBundle({ build: 'test', runtimes: [], dagboards: [], functions: [], data: [{ path: 'rates.csv', bytes: new Uint8Array([2]) }] });
    await client.unary(IMPORT_BUNDLE, { bundle: data, conflicts: 'skip' });

    expect(await dagboardIds(client)).toEqual(['Kept', 'New']);
    const whole = await readRepo(unzip(await client.unary(EXPORT_BUNDLE, {}) as Uint8Array), []);
    expect(whole.data.map(({ path, bytes }) => [path, [...bytes]])).toEqual([['prices.csv', [1]], ['rates.csv', [2]]]);

    expect((await store.list('mq.dagboard.Dagboard')).map(({ id }) => id)).toEqual(['Gone', 'Kept']);
    expect(await store.dataPaths()).toEqual(['prices.csv']);
    expect(persist).not.toHaveBeenCalled();
  });

  it("sees another tab's saves to the workspace", async () => {
    const { store, tab } = workspace();
    const { client } = draftOf(store);
    await put(client, 'Mine');
    await put(connect(createRouter({ store: tab })), 'Theirs');
    expect(await dagboardIds(client)).toEqual(['Mine', 'Theirs']);
  });

  it("runs the bricks saved in it on the workspace's hosts, and its dagboard's export imports into the workspace", async () => {
    const { store } = workspace();
    const host = new FakeHost({
      code: { [DOUBLE]: double },
      metadata: () => brickMeta({ x: t.float }, { '': t.float }),
    });
    const options = { hosts: new Map([['_root.lib/pyodide', host]]) };
    const ws = connect(createRouter({ store, ...options }));
    const { draft, client } = draftOf(store, options);

    await client.unary('mq.faasd.FunctionService/SaveTmpFunction', { functionCode: { functionId: '_private/double', code: DOUBLE, runtimeEnvId: PYODIDE } });
    await put(client, 'Doubling', {
      '@type': 'mq.dagboard.Dagboard', dag: { nodes: { 1: { function: { functionId: '_private/double' } } } }, tabs: [{ name: 'Main' }],
    });
    await expect(client.unary('mq.faasd.FunctionService/Compute', { functionId: '_private/double', inputs: { items: [{ name: 'x', value: { scalar: { float: 21 } } }] } }))
      .resolves.toMatchObject({ functionId: '_private/double', outputs: { items: [{ name: '', value: { scalar: { float: 42 } } }] } });
    expect(host.requests.map(({ method }) => method)).toEqual(['extractTmpFnMetadata', 'computeTmpFn']);
    await expect(ws.unary('mq.faasd.FunctionService/ListFunctions', { org: '_root', query: '.*', queryIsRegex: true })).resolves.toEqual({ items: {} });
    expect(await dagboardIds(ws)).toEqual([]);

    const bundle = await draft.export('Doubling');
    expect(await readRepo(unzip(bundle), [])).toMatchObject({ dagboards: [{ id: 'Doubling' }], bricks: [{ id: '_private/double', code: DOUBLE }], data: [] });
    await expect(errorOf(draft.export('None'))).resolves.toMatchObject({ code: Code.NOT_FOUND });
    await expect(ws.unary(IMPORT_BUNDLE, { bundle, conflicts: 'skip' }))
      .resolves.toMatchObject({ imported: { dagboards: ['Doubling'], functions: ['_private/double'] } });
    expect(await dagboardIds(ws)).toEqual(['Doubling']);
    await expect(ws.unary('mq.faasd.FunctionService/Compute', { functionId: '_private/double', inputs: { items: [{ name: 'x', value: { scalar: { float: 21 } } }] } }))
      .resolves.toMatchObject({ outputs: { items: [{ name: '', value: { scalar: { float: 42 } } }] } });
    // The bundle has the brick's metadata for its code, so the import asked the host for none
    expect(host.requests.map(({ method }) => method)).toEqual(['extractTmpFnMetadata', 'computeTmpFn', 'computeTmpFn']);
  });

  it("gives the bricks it runs its data files and the workspace's, and its dagboard's export carries those they name", async () => {
    const { store } = workspace();
    await store.write({ data: [{ path: 'prices.csv', bytes: new Uint8Array([1]) }, { path: 'rates.csv', bytes: new Uint8Array([7]) }] });
    const READS = 'def handle() -> float:\n    return len(open("data/prices.csv").read()) + len(open("data/sales/Orders.csv").read())\n';
    const host = new FakeHost({ code: { [READS]: () => ({}) }, metadata: () => brickMeta({}, { '': t.float }) });
    const options = { hosts: new Map([['_root.lib/pyodide', host]]) };
    const ws = connect(createRouter({ store, ...options }));
    const { draft, client } = draftOf(store, options);
    const data = writeBundle({ build: 'test', runtimes: [], dagboards: [], functions: [], data: [{ path: 'sales/Orders.csv', bytes: new Uint8Array([2]) }] });
    await client.unary(IMPORT_BUNDLE, { bundle: data, conflicts: 'skip' });
    await client.unary('mq.faasd.FunctionService/SaveTmpFunction', { functionCode: { functionId: '_private/reads', code: READS, runtimeEnvId: PYODIDE } });
    await put(client, 'Sales', {
      '@type': 'mq.dagboard.Dagboard', dag: { nodes: { 1: { function: { functionId: '_private/reads' } } } }, tabs: [{ name: 'Main' }],
    });
    const filesOf = async (router: Client): Promise<[string, number[]][]> => {
      await router.unary('mq.faasd.FunctionService/Compute', { functionId: '_private/reads' });
      const request = host.requests.at(-1);
      return request?.method === 'computeTmpFn' ? request.files.map(({ path, bytes }) => [path, [...bytes]]) : expect.unreachable(`the host got ${request?.method}`);
    };
    const named = [['prices.csv', [1]], ['sales/Orders.csv', [2]]];

    expect(await filesOf(client)).toEqual(named);
    const bundle = await draft.export('Sales');
    expect((await readRepo(unzip(bundle), [])).data.map(({ path, bytes }) => [path, [...bytes]])).toEqual(named);
    await ws.unary(IMPORT_BUNDLE, { bundle, conflicts: 'skip' });
    expect(await store.dataPaths()).toEqual(['prices.csv', 'rates.csv', 'sales/Orders.csv']);
    expect(await filesOf(ws)).toEqual(named);
  });

  it("is dropped when closed, and leaves the workspace's store open", async () => {
    const { store } = workspace();
    const { draft, client } = draftOf(store);
    await put(client, 'Draft');
    draft.close();
    await store.save({ type: 'mq.dagboard.Dagboard', id: 'After', object: { '@type': 'mq.dagboard.Dagboard' } });
    expect((await store.list('mq.dagboard.Dagboard')).map(({ id }) => id)).toEqual(['After']);
  });
});
