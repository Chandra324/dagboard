// The app's default sources, through the port router as backend-worker calls it: each read from
// the archive of the release the app pins, checked against its SHA-256, listed after the sources the
// user added, read-only, trusted and never removed, with the samples its index lists, which open
// in it and copy into the workspace; the built-in sources without the libraries they hold; and an
// app that pins none, whose sources are as they were.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { JsonObject } from '@bufbuild/protobuf';
import { defaultLibraryBrickIds, writeDgb } from '@microquant/contracts/dgb';
import { Client, Code, serve, type RpcError } from '@microquant/contracts/rpc';
import {
  BUILT_IN_SOURCE, READ_ONLY_SOURCE, SOURCES_ADD, SOURCES_COPY_DAGBOARD, SOURCES_ERROR_DOMAIN, SOURCES_LIST, SOURCES_REMOVE, SOURCES_UPDATE, SOURCES_USAGE,
  type DefaultSourcePin, type ListSourcesResponse,
} from '@microquant/contracts/sources';
import { afterEach, describe, expect, it } from 'vitest';
import { zip } from '../../src/bundles/files.ts';
import { createRouter, type RouterOptions } from '../../src/router.ts';
import { readArchive } from '../../src/sources/index.ts';
import { ObjectStore } from '../../src/store/index.ts';
import { brickMeta, fn, t } from '../engine/builders.ts';
import { FakeHost, libraryBrick } from '../hosts/fake-host.ts';
import { FakeFolders, handle } from './fake-drivers.ts';

const DAGBOARD = 'mq.dagboard.Dagboard';
const BRICK = brickMeta({ x: t.float }, { '': t.float });
const encode = (text: string) => new TextEncoder().encode(text);

// A sample of the examples library's math.sqrt, as the samples' folder keeps it: `examples.math.sqrt`
const ROOTS = writeDgb({
  title: 'Roots',
  dagboard: { dag: { nodes: { 1: fn('_root.lib/examples/math.sqrt', { x: t.float }, { '': t.float }) } }, tabs: [{ name: 'Main' }] },
} as Parameters<typeof writeDgb>[0], defaultLibraryBrickIds(['examples', 'brickutils']));

// The libraries' folders as an archive holds them: brickutils', and the samples' with the examples library
const BRICKUTILS = zip(new Map([
  ['py/brickutils/pyproject.toml', encode('[project]\nname = "microquant-brickutils"\n\n[tool.bricks]\nname = "brickutils"\n')],
  ['py/brickutils/brickutils/txt/upper.py', encode('def handle(x):\n    return x\n')],
]));
const SAMPLES = zip(new Map([
  ['examples/py/pyproject.toml', encode('[project]\nname = "microquant-examples"\n\n[tool.bricks]\nname = "examples"\n')],
  ['examples/py/examples/math/sqrt.py', encode('def handle(x):\n    return x ** 0.5\n')],
  ['dagboards/index.json', encode(JSON.stringify({ samples: [{ id: 'Roots', line: 'Square roots.', tags: ['sample'] }, { id: 'Gone' }] }))],
  ['dagboards/Roots.dgb', encode(ROOTS)],
  ['answers/roots.json', encode('{}')],
]));

const hex = async (bytes: Uint8Array) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))].map((b) => b.toString(16).padStart(2, '0')).join('');

const pin = async (name: string, title: string, archive: Uint8Array, libraries: string[]): Promise<DefaultSourcePin> => ({
  name, title, repo: `github.com/example/${name}`, ref: 'library/v1.4.3', sha256: await hex(archive), url: `https://app.example/default-sources/${name}.zip`, libraries,
});

let ports: MessagePort[] = [];
const closing: (() => void)[] = [];

afterEach(() => {
  ports.forEach((p) => p.close());
  ports = [];
  closing.splice(0).forEach((close) => close());
});

interface World {
  client: Client;
  folders: FakeFolders;
  /** The archives' URLs the app asked for, in order. */
  fetched: string[];
  /** The archives the fake hosting serves, by URL, or the status it answers with. */
  served: Map<string, Uint8Array | number>;
}

// A router over a workspace in IndexedDB with three libraries, and the default sources `pins`,
// whose archives the fake hosting serves
function world(pins: DefaultSourcePin[], served: Map<string, Uint8Array | number>, options: RouterOptions = {}): World {
  const store = new ObjectStore({ indexedDB: new IDBFactory(), persist: async () => true });
  closing.push(() => store.close());
  const folders = new FakeFolders();
  const fetched: string[] = [];
  const router = createRouter({
    store, hosts: new Map([['_root.lib/pyodide', new FakeHost({ metadata: () => BRICK })]]),
    library: [libraryBrick('examples', 'math.sqrt', BRICK), libraryBrick('brickutils', 'txt.upper', BRICK), libraryBrick('rexamples', 'stats.mean', BRICK)],
    sourceDrivers: [folders], defaultSources: pins,
    defaultSourcesFetch: async (url) => {
      fetched.push(url);
      const answer = served.get(url) ?? 404;
      return typeof answer === 'number' ? new Response(null, { status: answer }) : new Response(answer as Uint8Array<ArrayBuffer>);
    },
    ...options,
  });
  const { port1, port2 } = new MessageChannel();
  ports.push(port1, port2);
  serve(port2, router);
  return { client: new Client(port1), folders, fetched, served };
}

async function bothSources(): Promise<World> {
  const pins = [await pin('brickutils', 'brickutils', BRICKUTILS, ['brickutils']), await pin('starter', 'Samples', SAMPLES, ['examples'])];
  return world(pins, new Map([[pins[0]!.url, BRICKUTILS], [pins[1]!.url, SAMPLES]]));
}

const errorOf = (call: Promise<unknown>): Promise<RpcError> =>
  call.then(() => expect.unreachable('the call should have failed'), (e: unknown) => e as RpcError);
const infoOf = (err: RpcError) => (err.details as { reason: string; domain: string; metadata: Record<string, string> }[])[0];
const listed = async (client: Client) => (await client.unary(SOURCES_LIST, {})) as ListSourcesResponse;
const bucket = (name: string) => ({ org: '_root', name, objectType: DAGBOARD });
const get = (client: Client, name: string, objectId: string) =>
  client.unary('mq.object_store.SimpleObjectStore/GetObject', { objectRef: { bucket: bucket(name), ref: { objectId } } }) as Promise<{ object: JsonObject }>;
const functionIds = (object: unknown): string[] =>
  Object.values((object as { dag: { nodes: Record<string, { function: { functionId: string } }> } }).dag.nodes).map((node) => node.function.functionId);

describe('the default sources', () => {
  it('list after the workspace, read-only and trusted, at their pin, with the samples their index lists, and the libraries they hold leave the built-in ones', async () => {
    const { client } = await bothSources();
    const { sources, kinds, builtIn } = await listed(client);
    expect(sources.map(({ namespace, kind }) => [namespace, kind])).toEqual([['workspace', 'browser'], ['brickutils', 'default'], ['starter', 'default']]);
    expect(sources[2]).toEqual({
      namespace: 'starter', kind: 'default', title: 'Samples', access: 'read-only', library: 'examples', published: false,
      location: 'https://github.com/example/starter at library/v1.4.3',
      status: { writable: false, version: 'library/v1.4.3', lastRead: expect.any(String) as string },
      // Only the samples whose dagboard it has
      samples: [{ id: 'Roots', line: 'Square roots.', tags: ['sample'] }],
    });
    expect(sources[1]).not.toHaveProperty('samples');
    expect(sources[1]).not.toHaveProperty('untrusted');
    expect(kinds).toEqual(['folder']);
    expect(builtIn).toEqual([{ library: 'rexamples' }]);
  });

  it("can't be removed, changed or taken as a name, and refuse writes", async () => {
    const w = await bothSources();
    for (const [method, body] of [[SOURCES_REMOVE, { namespace: 'starter' }], [SOURCES_UPDATE, { namespace: 'starter', title: 'Mine' }], [SOURCES_USAGE, { namespace: 'brickutils' }]] as const) {
      const refused = await errorOf(w.client.unary(method, body));
      const title = body.namespace === 'starter' ? 'Samples' : 'brickutils';
      expect(refused, method).toMatchObject({
        code: Code.FAILED_PRECONDITION, message: `${title} is one of the app's default sources, which the app's releases update: it can't be removed or changed`,
      });
      expect(infoOf(refused)).toMatchObject({ reason: BUILT_IN_SOURCE, domain: SOURCES_ERROR_DOMAIN, metadata: { source: body.namespace } });
    }
    w.folders.place('Starter', { library: 'starter' });
    expect(await errorOf(w.client.unary(SOURCES_ADD, { kind: 'folder', folder: handle('Starter'), name: 'starter' })))
      .toMatchObject({ code: Code.INVALID_ARGUMENT, message: "starter is one of the app's libraries" });
    // Its library's name is taken, so the folder gets the next
    expect(await w.client.unary(SOURCES_ADD, { kind: 'folder', folder: handle('Starter') })).toMatchObject({ namespace: 'starter-2' });
    expect(await errorOf(w.client.unary(SOURCES_ADD, { kind: 'default', repo: 'https://github.com/example/starter' }))).toMatchObject({ code: Code.INVALID_ARGUMENT });

    const refused = await errorOf(w.client.unary('mq.object_store.SimpleObjectStore/PutObject', {
      bucket: bucket('starter'), objectId: 'Roots', object: { '@type': DAGBOARD, tabs: [{ name: 'Main' }] },
    }));
    expect(refused).toMatchObject({ code: Code.FAILED_PRECONDITION });
    expect(infoOf(refused)).toMatchObject({ reason: READ_ONLY_SOURCE, metadata: { source: 'starter' } });
  });

  it("open their dagboards, which use the app's libraries' bricks, and copy one into the workspace without asking to trust it", async () => {
    const w = await bothSources();
    await listed(w.client);
    expect(functionIds((await get(w.client, 'starter', 'Roots')).object)).toEqual(['_root.lib/examples/math.sqrt']);
    // The samples aren't the workspace's dagboards, so they list in their source alone
    const all = await w.client.unary('mq.object_store.SimpleObjectStore/ListObjects', { bucket: bucket('*') }) as { items: unknown[] };
    expect(all.items).toEqual([]);

    expect(await w.client.unary(SOURCES_COPY_DAGBOARD, { from: 'starter', id: 'Roots', to: 'workspace' })).toMatchObject({ id: 'Roots' });
    expect(functionIds((await get(w.client, '_private', 'Roots')).object)).toEqual(['_root.lib/examples/math.sqrt']);
    // Each archive was read once, for the list and the open after it
    expect([...w.fetched].sort()).toEqual(['https://app.example/default-sources/brickutils.zip', 'https://app.example/default-sources/starter.zip']);
  });

  it("say why they can't be read, an archive that isn't the one pinned or isn't there, and read it again once it is", async () => {
    const good = await pin('starter', 'Samples', SAMPLES, ['examples']);
    const w = world([{ ...good, sha256: '0'.repeat(64) }, await pin('brickutils', 'brickutils', BRICKUTILS, ['brickutils'])], new Map([[good.url, SAMPLES]]));
    const [, starter, brickutils] = (await listed(w.client)).sources;
    expect(starter).toMatchObject({
      namespace: 'starter', status: { writable: false, version: 'library/v1.4.3', error: expect.stringContaining("isn't the archive of github.com/example/starter at library/v1.4.3 that the app pins") as string },
    });
    expect(starter).not.toHaveProperty('samples');
    expect(brickutils!.status.error).toBe('could not read https://app.example/default-sources/brickutils.zip: 404');
    expect(await errorOf(get(w.client, 'starter', 'Roots'))).toMatchObject({ code: Code.UNAVAILABLE, message: expect.stringContaining("The app can't read Samples now") as string });

    w.served.set('https://app.example/default-sources/brickutils.zip', BRICKUTILS);
    expect((await listed(w.client)).sources[2]!.status).toEqual({ writable: false, version: 'library/v1.4.3', lastRead: expect.any(String) as string });
  });

  it("are none in an app that pins none, whose libraries are all built in", async () => {
    const { client } = world([], new Map());
    expect(await listed(client)).toEqual({
      sources: [expect.objectContaining({ namespace: 'workspace' })], kinds: ['folder'],
      builtIn: [{ library: 'brickutils' }, { library: 'examples' }, { library: 'rexamples' }],
    });
    expect(await errorOf(get(client, 'starter', 'Roots'))).toMatchObject({ code: Code.NOT_FOUND });
  });
});

describe("a default source's archive", () => {
  it("has its samples' dagboards and index, and none of its libraries' files", async () => {
    const read = await readArchive(await pin('starter', 'Samples', SAMPLES, ['examples']), async () => new Response(SAMPLES as Uint8Array<ArrayBuffer>));
    expect([...read.dagboards.keys()].sort()).toEqual(['dagboards/Roots.dgb', 'dagboards/index.json']);
    expect(read.samples).toEqual([{ id: 'Roots', line: 'Square roots.', tags: ['sample'] }]);
    const none = await readArchive(await pin('brickutils', 'brickutils', BRICKUTILS, ['brickutils']), async () => new Response(BRICKUTILS as Uint8Array<ArrayBuffer>));
    expect(none).toEqual({ dagboards: new Map(), samples: [] });
  });
});
