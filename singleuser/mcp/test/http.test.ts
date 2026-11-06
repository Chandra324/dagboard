// The server over Streamable HTTP for this machine, on a server of the test's:
// a POST's JSON answer, a batch's, 202 for notifications alone, and the errors a client gets for
// JSON that doesn't parse, a revision it doesn't speak, a body too large, another method, another
// path; a host or a page not on this machine refused, and CORS only for pages on it; and a log with
// no bodies. The bundle's --http mode is in stdio.test.ts.
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENDPOINT_OPERATIONS } from '@microquant/contracts/mcp-app';
import { createEndpoint } from '../src/endpoint.ts';
import { httpHandler, isLoopbackHost, isLoopbackOrigin, MAX_BODY_BYTES } from '../src/http.ts';

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };

describe('Streamable HTTP', () => {
  let server: Server;
  let url: string;
  const logged: string[] = [];

  beforeAll(async () => {
    server = createServer(httpHandler(createEndpoint(), { path: '/mcp', log: (line) => logged.push(line) }));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise((done) => server.close(done)));

  const post = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${url}/mcp`, { method: 'POST', headers: { ...JSON_HEADERS, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

  it('answers a POST with JSON, and nothing to keep', async () => {
    const answer = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-type')).toBe('application/json');
    expect(answer.headers.get('access-control-allow-origin')).toBeNull();
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(answer.headers.get('mcp-session-id')).toBeNull();
    expect(await answer.json()).toMatchObject({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-11-25', serverInfo: { name: 'dagboard-ai' } } });

    const listed = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { 'Mcp-Protocol-Version': '2025-11-25' });
    expect(((await listed.json()) as { result: { tools: unknown[] } }).result.tools).toHaveLength(ENDPOINT_OPERATIONS.length);
  });

  it('accepts notifications with 202, and answers a batch with the answers to its requests', async () => {
    const accepted = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(accepted.status).toBe(202);
    expect(await accepted.text()).toBe('');
    const batch = await post([{ jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', id: 'b', method: 'nope' }]);
    expect(await batch.json()).toEqual([
      { jsonrpc: '2.0', id: 'a', result: {} },
      { jsonrpc: '2.0', id: 'b', error: { code: -32601, message: 'Method not found: nope' } },
    ]);
  });

  it("refuses JSON that doesn't parse, a revision it doesn't speak, and a body too large", async () => {
    const unparsed = await post('{"jsonrpc":');
    expect(unparsed.status).toBe(400);
    expect(await unparsed.json()).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    const unspoken = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'Mcp-Protocol-Version': '2024-01-01' });
    expect(unspoken.status).toBe(400);
    const large = await post(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(MAX_BODY_BYTES) } }));
    expect([large.status, large.headers.get('connection')]).toEqual([413, 'close']);
  });

  it('has no stream or session to GET or DELETE, answers preflights from pages on this machine, and serves its path only', async () => {
    for (const method of ['GET', 'DELETE']) {
      const answer = await fetch(`${url}/mcp`, { method });
      expect(answer.status).toBe(405);
      expect(answer.headers.get('allow')).toBe('POST, OPTIONS');
    }
    const preflight = await fetch(`${url}/mcp`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:6274', 'Access-Control-Request-Method': 'POST' } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('http://localhost:6274');
    expect(preflight.headers.get('access-control-allow-headers')).toContain('Mcp-Protocol-Version');
    expect((await fetch(`${url}/`, { method: 'POST', body: '{}' })).status).toBe(404);
    expect((await fetch(`${url}/healthz`)).status).toBe(404);
  });

  it("refuses a page that isn't on this machine, and a host name that isn't it, as a rebound DNS name would send", async () => {
    const page = await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { Origin: 'https://evil.example' });
    expect([page.status, page.headers.get('access-control-allow-origin')]).toEqual([403, null]);
    // fetch sets Host itself, so this asks with node:http
    const { port } = server.address() as AddressInfo;
    const status = await new Promise<number | undefined>((done, fail) => {
      const asked = request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { ...JSON_HEADERS, Host: `evil.example:${port}` } }, (res) => {
        res.resume();
        done(res.statusCode);
      });
      asked.on('error', fail);
      asked.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }));
    });
    expect(status).toBe(403);
    expect([isLoopbackHost('localhost:8080'), isLoopbackHost('[::1]:8080'), isLoopbackHost('127.0.0.1'), isLoopbackHost('127.0.0.1.evil.example'), isLoopbackHost(undefined)])
      .toEqual([true, true, true, false, false]);
    expect([isLoopbackOrigin('http://127.0.0.1:6274'), isLoopbackOrigin('https://localhost'), isLoopbackOrigin('null'), isLoopbackOrigin('http://localhost.evil.example')])
      .toEqual([true, true, false, false]);
  });

  it('logs the method, status and time of each request, never its body', async () => {
    await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'compute_dag', arguments: { dagboard_json: 'the-users-secret' } } });
    expect(logged.at(-1)).toMatch(/^POST 200 \d+ms$/);
    expect(logged.join('\n')).not.toContain('the-users-secret');
  });
});
