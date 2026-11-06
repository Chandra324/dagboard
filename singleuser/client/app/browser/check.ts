// The page that browser/pyodide.ts runs bricks on: the app's workers, started as
// main.tsx starts them, with the monoserver's methods on window.monoserver for the script, in the
// gateway's JSON, as backend-worker calls them.
import { Client, CONNECT, RpcError, type RpcStatus } from '@microquant/contracts/rpc';
import { startRuntimeWorkers } from '@microquant/contracts/runtime-worker';
import { RUNTIMES, startMonoserverWorker } from '../src/workers.ts';

export type Answer = { ok: true; response: unknown } | { ok: false; error: RpcStatus } | { ok: false; aborted: string };

interface CheckPage {
  /** Calls a method, cancelling it after `cancelAfterMs` if it's given. */
  call(method: string, body: unknown, cancelAfterMs?: number): Promise<Answer>;
  /** Checks code in Pyodide's runtime, which starts a worker the first time, and gives the time since navigation, in ms. */
  ready(): Promise<number>;
}

declare global {
  interface Window {
    monoserver: CheckPage;
  }
}

const rpc = new MessageChannel();
const spawner = new MessageChannel();
startMonoserverWorker().postMessage(CONNECT, [rpc.port2, spawner.port2]);
startRuntimeWorkers(spawner.port1, RUNTIMES);
const client = new Client(rpc.port1);

const call: CheckPage['call'] = async (method, body, cancelAfterMs) => {
  try {
    return { ok: true, response: await client.unary(method, body, { signal: cancelAfterMs === undefined ? undefined : AbortSignal.timeout(cancelAfterMs) }) };
  } catch (err) {
    if (err instanceof RpcError) {
      return { ok: false, error: err.status };
    }
    if (err instanceof DOMException) {
      return { ok: false, aborted: err.name };
    }
    throw err;
  }
};

window.monoserver = {
  call,
  ready: async () => {
    const answer = await call('mq.faasd.FunctionService/ValidateSyntax', { functionId: '_root.lib/pyodide/ready', code: 'def handle() -> int:\n    return 1\n' });
    if (!answer.ok) {
      throw new Error(`the first brick failed: ${JSON.stringify(answer)}`);
    }
    return Math.round(performance.now());
  },
};
