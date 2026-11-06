// Bricks' HTTP requests on Pyodide in Node: answered from recorded answers, a request with
// none failing as an unreachable host does, and, when recording, sent once and logged. A brick
// sends them with requests, through urllib3, as the API bricks of the examples library do. Two
// Pyodide hosts, one replaying and one recording, each in its own worker thread.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IDBFactory } from 'fake-indexeddb';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ObjectStore } from '../../src/store/index.ts';
import { fn, t, v } from '../engine/builders.ts';
import { answerKey, pyodideMonoserver, RECORDING_ORIGIN, type PyodideMonoserver, type RecordedAnswer } from '../../src/node/pyodide-monoserver.ts';

const RATES = 'https://rates.example.com/v1/latest';
const BRICK = `import requests


def handle(url: str) -> str:
    response = requests.get(url, params={'base': 'EUR'}, headers={'Accept': 'application/json'})
    return f"{response.status_code} {response.headers.get('content-type')} {response.text}"
`;

const folder = mkdtempSync(join(tmpdir(), 'recorded-http-test-'));
const stores: ObjectStore[] = [];
const monoservers: PyodideMonoserver[] = [];

async function start(http: { answers: string; log?: string }): Promise<PyodideMonoserver> {
  const store = new ObjectStore({ indexedDB: new IDBFactory(), persist: async () => true });
  const monoserver = await pyodideMonoserver({ store }, [], http);
  stores.push(store);
  monoservers.push(monoserver);
  await monoserver.client.unary('mq.faasd.FunctionService/SaveTmpFunction', {
    functionCode: { functionId: '_private/get', code: BRICK, runtimeEnvId: { org: '_root', bucket: 'lib', name: 'pyodide' } },
  });
  return monoserver;
}

// The brick's answer for `url`, or its error
async function get(monoserver: PyodideMonoserver, url: string): Promise<string | undefined> {
  const dag = { nodes: { 1: fn('_private/get', { url: { type: t.str, fixture: v.str(url) } }, { '': t.str }) }, arcs: [] };
  const { results } = (await monoserver.client.unary('mq.dag.DagService/Compute', { dag })) as DagResultsJson;
  return results?.[0]?.error?.message ?? (results?.[0]?.results?.items?.[0]?.value?.scalar as { string?: string } | undefined)?.string;
}

afterAll(() => {
  monoservers.forEach((monoserver) => monoserver.close());
  stores.forEach((store) => store.close());
  rmSync(folder, { recursive: true, force: true });
});

describe('recorded answers', () => {
  let monoserver: PyodideMonoserver;

  beforeAll(async () => {
    const answers = join(folder, 'answers');
    const answer: RecordedAnswer = { status: 200, headers: { 'content-type': 'application/json' }, body: '{"EUR":1}' };
    // As urllib3 sends it, with the default port, which the key leaves out
    expect(answerKey('get', 'https://rates.example.com:443/v1/latest?base=EUR')).toBe(`GET ${RATES}?base=EUR`);
    mkdirSync(answers);
    writeFileSync(join(answers, 'rates.json'), JSON.stringify({ [`GET ${RATES}?base=EUR`]: answer }));
    monoserver = await start({ answers });
  });

  it('answer the requests they have', async () => {
    expect(await get(monoserver, RATES)).toBe('200 application/json {"EUR":1}');
  });

  it('fail a request they have none for, as an unreachable host', async () => {
    expect(await get(monoserver, 'https://rates.example.com/v1/other')).toMatch(/No recorded answer to GET https:\/\/rates\.example\.com(:443)?\/v1\/other\?base=EUR/);
  });
});

describe('recording', () => {
  let monoserver: PyodideMonoserver;
  let server: Server;
  const asked: { url: string; origin?: string; accept?: string }[] = [];
  const log = join(folder, 'log.jsonl');

  beforeAll(async () => {
    server = createServer((request, response) => {
      asked.push({ url: request.url!, origin: request.headers.origin, accept: request.headers.accept });
      response.writeHead(200, { 'content-type': 'text/csv', 'access-control-allow-origin': '*', 'x-other': 'left out' }).end('year,value\n2024,1.29\n');
    });
    await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
    monoserver = await start({ answers: join(folder, 'none'), log });
  });

  afterAll(() => {
    server?.close();
  });

  it('sends a request once, with its headers and the recording origin, and logs every answer it gives', async () => {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/data.csv`;
    expect(await get(monoserver, url)).toBe('200 text/csv year,value\n2024,1.29\n');
    expect(await get(monoserver, url)).toBe('200 text/csv year,value\n2024,1.29\n');
    expect(asked).toEqual([{ url: '/data.csv?base=EUR', origin: RECORDING_ORIGIN, accept: 'application/json' }]);
    const answer: RecordedAnswer = { status: 200, headers: { 'content-type': 'text/csv', 'access-control-allow-origin': '*' }, body: 'year,value\n2024,1.29\n' };
    const logged = readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as unknown);
    expect(logged).toEqual([{ key: `GET ${url}?base=EUR`, answer }, { key: `GET ${url}?base=EUR`, answer }]);
  });
});
