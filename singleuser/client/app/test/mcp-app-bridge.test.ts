// The app's side of the MCP Apps extension, against a fake client: ui/initialize with
// the app's display modes and tools, then initialized; the call's arguments and the endpoint's
// answer, or the client's cancel; context changes; what the app sends the model; the endpoint's
// tools it calls through the client; size changes, told once each; a link to open; and the
// requests the client sends the app, its own tools' among them.
import { MCP_APPS_PROTOCOL_VERSION } from '@microquant/contracts/mcp-app';
import { describe, expect, it, vi } from 'vitest';
import { connectToHost, HostError, type AppTools, type HostBridge } from '../src/mcp-app/bridge.ts';

interface Message {
  jsonrpc: '2.0';
  id?: string | number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string };
}

/** A client that frames the app: what the app posted it, and what it posts the app. */
function fakeClient() {
  const view = new EventTarget();
  const sent: Message[] = [];
  const host = { postMessage: (message: Message) => sent.push(message) };
  const deliver = (data: unknown, source: unknown = host) =>
    view.dispatchEvent(Object.assign(new Event('message'), { data, source }));
  const post = (message: Omit<Message, 'jsonrpc'>) => deliver({ jsonrpc: '2.0', ...message });
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  /** The latest request the app sent for `method`. */
  const request = (method: string) => [...sent].reverse().find((message) => message.method === method && message.id !== undefined);
  /** Connects, answering ui/initialize with `hostContext`. */
  const connect = async (tools?: AppTools, hostContext: Record<string, unknown> = { theme: 'dark', displayMode: 'inline' }) => {
    const connecting = connectToHost({
      view: view as unknown as Window, host: host as unknown as Window, appInfo: { name: 'dagboard.ai', version: '1.2.3' }, ...(tools && { tools }),
    });
    await flush();
    post({ id: request('ui/initialize')!.id, result: { protocolVersion: MCP_APPS_PROTOCOL_VERSION, hostInfo: { name: 'Claude', version: '9' }, hostContext } });
    return connecting;
  };
  /** Answers the latest request for `method` with `result`. */
  const answer = (method: string, result: unknown) => post({ id: request(method)!.id, result });
  return { view, host, sent, deliver, post, flush, request, connect, answer };
}

describe('connecting', () => {
  it("asks ui/initialize with the app's modes and tools, and says initialized once the client answers", async () => {
    const client = fakeClient();
    const tools: AppTools = { list: () => [], call: vi.fn() };
    const bridge = await client.connect(tools);
    expect(client.sent[0]).toEqual({
      jsonrpc: '2.0', id: 1, method: 'ui/initialize',
      params: {
        appInfo: { name: 'dagboard.ai', version: '1.2.3' },
        appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'], tools: { listChanged: false } },
        protocolVersion: MCP_APPS_PROTOCOL_VERSION,
      },
    });
    expect(client.sent[1]).toEqual({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} });
    expect(bridge.host).toEqual({ name: 'Claude', version: '9' });
    expect(bridge.context()).toEqual({ theme: 'dark', displayMode: 'inline' });
  });

  it('declares no tools without them, refuses a page that no client frames, and fails when the client refuses', async () => {
    const client = fakeClient();
    await client.connect();
    expect(client.sent[0]!.params!.appCapabilities).toEqual({ availableDisplayModes: ['inline', 'fullscreen'] });

    const alone = new EventTarget() as unknown as Window;
    await expect(connectToHost({ view: alone, host: alone, appInfo: { name: 'x', version: '1' } })).rejects.toThrow('only in an AI client');

    const refused = fakeClient();
    const connecting = connectToHost({ view: refused.view as unknown as Window, host: refused.host as unknown as Window, appInfo: { name: 'x', version: '1' } });
    await refused.flush();
    refused.post({ id: 1, error: { code: -32000, message: 'no apps here' } });
    await expect(connecting).rejects.toEqual(new HostError(-32000, 'no apps here'));
  });

  it('hears only its parent', async () => {
    const client = fakeClient();
    const bridge = await client.connect();
    const changed = vi.fn();
    bridge.onContextChanged(changed);
    client.deliver({ jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme: 'light' } }, {});
    client.deliver({ method: 'ui/notifications/host-context-changed', params: { theme: 'light' } });
    expect(changed).not.toHaveBeenCalled();
    expect(bridge.context().theme).toBe('dark');
  });
});

describe('the tool call', () => {
  it("gives its arguments and the endpoint's answer, and follows the context", async () => {
    const client = fakeClient();
    const bridge = await client.connect();
    const changed = vi.fn();
    const stop = bridge.onContextChanged(changed);
    client.post({ method: 'ui/notifications/tool-input-partial', params: { arguments: { a: 1 } } });
    client.post({ method: 'ui/notifications/tool-input', params: { arguments: { dagboard_json: '{}' } } });
    client.post({ method: 'ui/notifications/tool-result', params: { content: [{ type: 'text', text: 'ok' }], structuredContent: { operation: 'compute_dag', call: 'c1' } } });
    await expect(bridge.toolArguments).resolves.toEqual({ dagboard_json: '{}' });
    await expect(bridge.toolResult).resolves.toEqual({ content: [{ type: 'text', text: 'ok' }], structuredContent: { operation: 'compute_dag', call: 'c1' } });

    client.post({ method: 'ui/notifications/host-context-changed', params: { displayMode: 'fullscreen' } });
    expect(bridge.context()).toEqual({ theme: 'dark', displayMode: 'fullscreen' });
    expect(changed).toHaveBeenCalledWith({ theme: 'dark', displayMode: 'fullscreen' });
    stop();
    client.post({ method: 'ui/notifications/host-context-changed', params: { theme: 'light' } });
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('rejects both when the client cancels the call', async () => {
    const client = fakeClient();
    const bridge = await client.connect();
    client.post({ method: 'ui/notifications/tool-cancelled', params: { reason: 'the user stopped it' } });
    await expect(bridge.toolArguments).rejects.toThrow('The AI client cancelled the call: the user stopped it');
    await expect(bridge.toolResult).rejects.toThrow('cancelled');
  });
});

describe('what the app sends', () => {
  it("gives the model context, starts a turn, calls the endpoint's tools, asks for a display mode and to open a link, and tells each new size once", async () => {
    const client = fakeClient();
    const bridge = await client.connect();

    const updated = bridge.updateModelContext({ text: 'the output', structured: { n: 1 } });
    await client.flush();
    expect(client.request('ui/update-model-context')!.params).toEqual({ content: [{ type: 'text', text: 'the output' }], structuredContent: { n: 1 } });
    client.answer('ui/update-model-context', {});
    await updated;

    const said = bridge.sendMessage('dagboard.ai ran it.');
    await client.flush();
    expect(client.request('ui/message')!.params).toEqual({ role: 'user', content: [{ type: 'text', text: 'dagboard.ai ran it.' }] });
    client.post({ id: client.request('ui/message')!.id, error: { code: -32000, message: 'not now' } });
    await expect(said).rejects.toEqual(new HostError(-32000, 'not now'));

    // One of the endpoint's tools, through the client
    const called = bridge.callServerTool('account_save_dagboard', { resource_id: 'Prices' });
    await client.flush();
    expect(client.request('tools/call')!.params).toEqual({ name: 'account_save_dagboard', arguments: { resource_id: 'Prices' } });
    client.answer('tools/call', { content: [{ type: 'text', text: 'Saved.' }], isError: false });
    await expect(called).resolves.toEqual({ content: [{ type: 'text', text: 'Saved.' }], isError: false });

    const mode = bridge.requestDisplayMode('fullscreen');
    await client.flush();
    client.answer('ui/request-display-mode', { mode: 'inline' });
    await expect(mode).resolves.toBe('inline');

    const opened = bridge.openLink('https://dagboard.ai/dagboards/prices');
    await client.flush();
    expect(client.request('ui/open-link')!.params).toEqual({ url: 'https://dagboard.ai/dagboards/prices' });
    client.answer('ui/open-link', {});
    await expect(opened).resolves.toBeUndefined();

    bridge.sizeChanged({ width: 800, height: 640 });
    bridge.sizeChanged({ width: 800, height: 640 });
    bridge.sizeChanged({ width: 700, height: 640 });
    expect(client.sent.filter((message) => message.method === 'ui/notifications/size-changed').map(({ params }) => params)).toEqual([
      { width: 800, height: 640 }, { width: 700, height: 640 },
    ]);

    bridge.close();
    client.post({ method: 'ui/notifications/host-context-changed', params: { theme: 'light' } });
    expect(bridge.context().theme).toBe('dark');
  });
});

describe("the client's requests", () => {
  it("answers ping, the app's tools, and teardown once its listeners are done, and no other method", async () => {
    const client = fakeClient();
    const tools: AppTools = {
      list: () => [{ name: 'list_dagboards', inputSchema: { type: 'object' } }],
      call: vi.fn(async (name: string) => {
        if (name === 'broken') {
          throw new Error('no such tool');
        }
        return { content: [{ type: 'text', text: '{"dagboards":[]}' }], isError: false };
      }),
    };
    const bridge: HostBridge = await client.connect(tools);
    const answerTo = async (id: string) => {
      await client.flush();
      return client.sent.find((message) => message.id === id && message.method === undefined);
    };

    client.post({ id: 'p', method: 'ping' });
    expect(await answerTo('p')).toEqual({ jsonrpc: '2.0', id: 'p', result: {} });
    client.post({ id: 'l', method: 'tools/list' });
    expect((await answerTo('l'))!.result).toEqual({ tools: [{ name: 'list_dagboards', inputSchema: { type: 'object' } }] });
    client.post({ id: 'c', method: 'tools/call', params: { name: 'list_dagboards', arguments: {} } });
    expect((await answerTo('c'))!.result).toEqual({ content: [{ type: 'text', text: '{"dagboards":[]}' }], isError: false });
    client.post({ id: 'b', method: 'tools/call', params: { name: 'broken' } });
    expect((await answerTo('b'))!.error).toEqual({ code: -32602, message: 'no such tool' });
    client.post({ id: 'x', method: 'tools/call', params: { arguments: [] } });
    expect((await answerTo('x'))!.error!.code).toBe(-32602);
    client.post({ id: 'u', method: 'ui/open-link' });
    expect((await answerTo('u'))!.error).toEqual({ code: -32601, message: 'dagboard.ai has no method ui/open-link' });

    const order: string[] = [];
    bridge.onTeardown(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push('listener');
    });
    client.post({ id: 't', method: 'ui/resource-teardown', params: { reason: 'gone' } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    order.push(client.sent.some((message) => message.id === 't') ? 'answered' : 'not yet');
    expect(order).toEqual(['listener', 'answered']);
  });

  it('has no tools without them', async () => {
    const client = fakeClient();
    await client.connect();
    client.post({ id: 'l', method: 'tools/list' });
    await client.flush();
    expect(client.sent.find((message) => message.id === 'l')!.error!.code).toBe(-32601);
  });
});
