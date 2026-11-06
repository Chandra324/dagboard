// The relay's messages between the local MCP server and the user's app tab: each reader
// takes the messages of its version and nothing else, so either end can ignore what it doesn't know.
import { describe, expect, it } from 'vitest';
import { DEFAULT_RELAY_PORT, readServerMessage, readTabMessage, RELAY_SUBPROTOCOL, relayUrl } from '../src/mcp-relay.ts';

describe('the relay', () => {
  it('is at ws://127.0.0.1:8787/relay by default, with its version in the subprotocol', () => {
    expect([DEFAULT_RELAY_PORT, relayUrl(), relayUrl(9000), RELAY_SUBPROTOCOL]).toEqual([8787, 'ws://127.0.0.1:8787/relay', 'ws://127.0.0.1:9000/relay', 'dagboard-relay.v1']);
  });

  it("reads the tab's messages, without fields it doesn't know", () => {
    expect(readTabMessage('{"type":"pair","code":"AB12-CD34"}')).toEqual({ type: 'pair', code: 'AB12-CD34' });
    expect(readTabMessage('{"type":"hello","token":"t","extra":1}')).toEqual({ type: 'hello', token: 't' });
    expect(readTabMessage('{"type":"result","id":"r1","text":"[]","isError":false}')).toEqual({ type: 'result', id: 'r1', text: '[]', isError: false });
    for (const text of ['', 'null', '[]', '{"type":"pair"}', '{"type":"result","id":"r1","text":"[]"}', '{"type":"status"}', '{"type":"paired","token":"t"}']) {
      expect(readTabMessage(text), text).toBeUndefined();
    }
  });

  it("reads the server's messages, without fields it doesn't know", () => {
    expect(readServerMessage('{"type":"paired","token":"t"}')).toEqual({ type: 'paired', token: 't' });
    expect(readServerMessage('{"type":"ready"}')).toEqual({ type: 'ready' });
    const call = { type: 'call', id: 'r1', name: 'save_dagboard', arguments: { dagboard_json: '{}' }, confirm: true, readOnly: false };
    expect(readServerMessage(JSON.stringify({ ...call, later: true }))).toEqual(call);
    expect(readServerMessage('{"type":"cancel","id":"r1","reason":"timeout"}')).toEqual({ type: 'cancel', id: 'r1', reason: 'timeout' });
    for (const text of ['{', '{"type":"call","id":"r1","name":"x","arguments":[],"confirm":true,"readOnly":false}', '{"type":"cancel","id":"r1","reason":"bored"}', '{"type":"hello","token":"t"}']) {
      expect(readServerMessage(text), text).toBeUndefined();
    }
  });
});
