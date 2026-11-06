// A default source's sample on Pyodide, as the app runs it with default sources: the samples'
// folder as an archive of the libraries' layout, which the monoserver reads at its pin, and a
// Python sample of it, opened in its source, whose library bricks compute, with its widgets'
// default values, with no node failing.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { IDBFactory } from 'fake-indexeddb';
import type { JsonObject } from '@bufbuild/protobuf';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import type { DefaultSourcePin, ListSourcesResponse } from '@microquant/contracts/sources';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { zip } from '../../src/bundles/files.ts';
import { pyodideMonoserver, type PyodideMonoserver } from '../../src/node/pyodide-monoserver.ts';
import { ObjectStore } from '../../src/store/index.ts';

const USERLIBS = fileURLToPath(new URL('../../../../userlibs/', import.meta.url));
// A sample whose bricks need no network: its prices are a random walk of the symbol and the day
const SAMPLE = 'Prices and indicators';

// The samples' dagboards and the examples library's pyproject.toml, at their paths in the libraries' folders
const ARCHIVE = zip(new Map([
  ...readdirSync(`${USERLIBS}dagboards`).map((name) => [`dagboards/${name}`, readFileSync(`${USERLIBS}dagboards/${name}`)] as const),
  ['examples/py/pyproject.toml', readFileSync(`${USERLIBS}examples/py/pyproject.toml`)],
]));
const PIN: DefaultSourcePin = {
  name: 'examples', title: 'Samples', repo: 'github.com/micro-quant/samples', ref: 'library/v1.0.0', sha256: createHash('sha256').update(ARCHIVE).digest('hex'),
  url: 'https://app.example/default-sources/examples.zip', libraries: ['examples', 'rexamples'],
};

let monoserver: PyodideMonoserver;
let store: ObjectStore;

beforeAll(async () => {
  store = new ObjectStore({ indexedDB: new IDBFactory(), persist: async () => true });
  monoserver = await pyodideMonoserver({
    store, defaultSources: [PIN], defaultSourcesFetch: async (url) => (url === PIN.url ? new Response(ARCHIVE as Uint8Array<ArrayBuffer>) : new Response(null, { status: 404 })),
  });
});

afterAll(() => {
  monoserver?.close();
  store?.close();
});

describe("a default source's sample on Pyodide", () => {
  it('lists in its source, opens there, and computes with no node failing', async () => {
    const { sources } = (await monoserver.client.unary('singleuser.Sources/List', {})) as ListSourcesResponse;
    expect(sources.find(({ namespace }) => namespace === 'examples')?.samples?.map(({ id }) => id)).toContain(SAMPLE);
    const { object } = (await monoserver.client.unary('mq.object_store.SimpleObjectStore/GetObject', {
      objectRef: { bucket: { org: '_root', name: 'examples', objectType: 'mq.dagboard.Dagboard' }, ref: { objectId: SAMPLE } },
    })) as { object: JsonObject };
    // With its widgets' default values, as the app's page computes it
    const { results = [] } = (await monoserver.client.unary('mq.dag.DagService/Compute', { dag: object.dag, outputFixtures: object.defaultValues ?? {} })) as DagResultsJson;
    expect(results.length).toBeGreaterThan(0);
    expect(results.filter(({ error }) => error !== undefined).map(({ id, error }) => `${id}: ${error?.code} ${error?.message}`)).toEqual([]);
  }, 180_000);
});
