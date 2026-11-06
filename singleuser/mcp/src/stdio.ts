// The server over MCP's stdio transport, for a client that starts it, such as Claude Desktop or
// Claude Code: each line of the input is one JSON-RPC message, or a batch, and each answer is one
// line of the output, which carries nothing else. The process serves that one client, so it keeps
// what the client said in `initialize` (Connection). A call in the user's tab answers once it's
// done, so answers may come in another order than their requests, as JSON-RPC allows, and the
// client's notifications/cancelled stops one. Logs go to stderr, never a message's body.
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { PARSE_ERROR, type Connection, type Endpoint, type JsonRpcMessage } from './endpoint.ts';

interface StdioOptions {
  /** Where each line that isn't a message goes. Default: stderr. */
  log?: (line: string) => void;
}

/**
 * Serves `endpoint` on `input` and `output` until the input ends, which stops the calls still in
 * the tab: the promise resolves once their answers are out.
 */
export function serveStdio(endpoint: Endpoint, input: Readable, output: Writable, { log = (line) => console.error(line) }: StdioOptions = {}): Promise<void> {
  const connection: Connection = {};
  const send = (answer: unknown) => output.write(`${JSON.stringify(answer)}\n`);
  const answering = new Set<Promise<void>>();
  const answer = (answered: Promise<unknown>) => {
    const sent = answered.then((answer) => {
      if (answer !== undefined) {
        send(answer);
      }
    });
    answering.add(sent);
    void sent.finally(() => answering.delete(sent));
  };
  const lines = createInterface({ input, crlfDelay: Infinity });
  lines.on('line', (line) => {
    if (line.trim() === '') {
      return;
    }
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      log('A line of the input is not JSON');
      send({ jsonrpc: '2.0', id: null, error: { code: PARSE_ERROR, message: 'Parse error' } });
      return;
    }
    if (Array.isArray(message)) {
      answer(Promise.all(message.map((one) => endpoint.handle(one, connection))).then((answers) => {
        const sent = answers.filter((one): one is JsonRpcMessage => one !== undefined);
        return sent.length > 0 ? sent : undefined;
      }));
      return;
    }
    answer(endpoint.handle(message, connection));
  });
  return new Promise((resolve) => lines.on('close', () => {
    for (const call of connection.calls?.values() ?? []) {
      call.abort();
    }
    void Promise.all(answering).then(() => resolve());
  }));
}
