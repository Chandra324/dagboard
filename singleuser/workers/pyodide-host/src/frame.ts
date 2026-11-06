// The program that the Pyodide hosts' frame runs, which the window sends with LOAD
// (frame-document.ts), and the messages between the window and the frame, on the port LOAD brings.
//
// - **Ready.** The program answers `ready`, with whether the frame's origin is opaque, which the
//   window requires, and whether it's cross-origin isolated, so its workers can be interrupted.
// - **Workers.** The window sends the hosts' worker script once, as text, and the frame runs each
//   host from it: in a classic worker from a blob: URL, which imports the script, as a module, from
//   another, since an opaque origin can start no module worker from one in Chromium. Messages that
//   come before the module has loaded wait for it. WebKit starts no worker from a blob: URL here,
//   under the page's COEP, and its workers can't import one, so where a first worker from one
//   fails, the frame starts each host as a module worker from a data: URL instead, and RELAY tells
//   the worker to import its scripts from data: URLs too. A start transfers the port the worker's
//   files come on, which the worker gets with RELAY (relay.ts), with the folder of Pyodide's own
//   files where the start names one outside the assets, and a connect the port the
//   monoserver calls it on, which may come later: a host that the window prestarts gets its
//   Prestart after RELAY, before the pool asks for it. A worker that fails, or whose script does,
//   exits, saying why.
// - **Interrupts.** The monoserver's interrupt buffer can't reach the frame, which is another
//   agent cluster, so the frame relays each worker's port: it gives Start a buffer of its own
//   where it's isolated, writes SIGINT to it on the Interrupt call while a call runs, and clears it
//   before a call's answer goes back, so a late Interrupt never reaches the next brick.
//
// hostWorkers is the program: FRAME_PROGRAM is its source, so it must use only its arguments and
// the frame's globals.

import { Code, CONNECT } from '@microquant/contracts/rpc';
import { INTERRUPT_RUNTIME_WORKER, SIGINT, START_RUNTIME_WORKER } from '@microquant/contracts/runtime-worker';
import { PRESTART, PYODIDE_LOADED } from './assets.ts';
import { PORT_GLOBAL } from './frame-document.ts';
import { RELAY } from './relay.ts';

/**
 * What the window posts on the frame's port. A start transfers the port the worker's files come on,
 * and a connect, after it, the worker's port. A start with `prestart` prestarts the host from those assets,
 * and one with `core` names the folder of Pyodide's own files where it isn't the assets'.
 */
export type ToFrame =
  | { type: 'script'; text: string }
  | { type: 'start'; id: number; assets: string; prestart?: string; core?: string }
  | { type: 'connect'; id: number }
  | { type: 'terminate'; id: number };

/** What the frame posts on its port. */
export type FromFrame =
  | { type: 'ready'; opaque: boolean; isolated: boolean }
  | { type: 'loaded'; id: number }
  | { type: 'exit'; id: number; message: string };

/** The names the program needs, which it can't import. */
export interface FrameNames {
  connect: string;
  relay: string;
  prestart: string;
  loaded: string;
  start: string;
  interrupt: string;
  sigint: number;
  unimplemented: number;
}

const NAMES: FrameNames = {
  connect: CONNECT,
  relay: RELAY,
  prestart: PRESTART,
  loaded: PYODIDE_LOADED,
  start: START_RUNTIME_WORKER,
  interrupt: INTERRUPT_RUNTIME_WORKER,
  sigint: SIGINT,
  unimplemented: Code.UNIMPLEMENTED,
};

// A message of the monoserver's RPC (@microquant/contracts/rpc), as the frame relays it
interface RpcMessage {
  kind?: string;
  id?: number;
  method?: string;
  body?: unknown;
  value?: unknown;
}

/** Starts and relays the hosts' workers as the window asks on `port`. The frame's program. */
export function hostWorkers(port: MessagePort, names: FrameNames): void {
  const opaque = self.origin === 'null';
  const isolated = opaque && self.crossOriginIsolated && typeof SharedArrayBuffer === 'function';
  // Each host's worker once it has started, the ports to close with it, and the monoserver's port
  // until the worker can take it
  const workers = new Map<number, { worker?: Worker; ports: MessagePort[]; rpc?: MessagePort }>();
  // The hosts' script, once the window has sent it, the classic worker that imports it, and the
  // script as a data: URL, where workers start from those
  let script: string | undefined;
  let bootstrap: string | undefined;
  let dataModule: string | undefined;

  // Whether a worker can start from a blob: URL here, which WebKit's can't under the page's COEP
  const blobWorkers = new Promise<boolean>((resolve) => {
    let probe: Worker;
    try {
      probe = new Worker(URL.createObjectURL(new Blob(['postMessage(0);'], { type: 'text/javascript' })), { name: 'probe' });
    } catch {
      resolve(false);
      return;
    }
    probe.addEventListener('message', () => {
      probe.terminate();
      resolve(true);
    });
    probe.addEventListener('error', (event) => {
      event.preventDefault();
      probe.terminate();
      resolve(false);
    });
  });

  // The hosts' script as a data: URL, which takes a while for a large one, and only where needed
  const dataURL = (text: string): string => {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:text/javascript;base64,${btoa(binary)}`;
  };

  const exit = (id: number, message: string): void => {
    const started = workers.get(id);
    started?.worker?.terminate();
    started?.ports.forEach((p) => p.close());
    workers.delete(id);
    port.postMessage({ type: 'exit', id, message } satisfies FromFrame);
  };

  // A Uint8Array that owns its buffer, which can move rather than be copied
  const moved = (value: unknown): Transferable[] =>
    value instanceof Uint8Array && value.buffer instanceof ArrayBuffer && value.byteOffset === 0 && value.byteLength === value.buffer.byteLength
      ? [value.buffer]
      : [];

  // Relays the RPC between the monoserver's port and the worker's, and answers Interrupt
  const relay = (outer: MessagePort, inner: MessagePort, buffer: Uint8Array | undefined): void => {
    const running = new Set<number>();
    outer.onmessage = ({ data }: MessageEvent<RpcMessage | null>) => {
      if (data?.kind === 'call' && data.method === names.interrupt) {
        if (buffer === undefined) {
          const message = "this browser can't interrupt a brick in the Pyodide hosts' frame";
          outer.postMessage({ kind: 'error', id: data.id, status: { code: names.unimplemented, message, details: [] } });
          return;
        }
        if (running.size > 0) {
          Atomics.store(buffer, 0, names.sigint);
        }
        outer.postMessage({ kind: 'result', id: data.id, value: {} });
        return;
      }
      if (data?.kind === 'call' && typeof data.id === 'number') {
        running.add(data.id);
        if (data.method === names.start && buffer !== undefined && typeof data.body === 'object' && data.body !== null) {
          data.body = { ...data.body, interrupt: buffer };
        }
      }
      inner.postMessage(data, moved(data?.body));
    };
    inner.onmessage = ({ data }: MessageEvent<RpcMessage | null>) => {
      if ((data?.kind === 'result' || data?.kind === 'error' || data?.kind === 'end') && typeof data.id === 'number') {
        running.delete(data.id);
        if (buffer !== undefined && running.size === 0) {
          Atomics.store(buffer, 0, 0);
        }
      }
      outer.postMessage(data, moved(data?.value));
    };
  };

  // Gives the worker the monoserver's port, through the relay
  const connect = (started: { worker?: Worker; ports: MessagePort[] }, worker: Worker, rpc: MessagePort): void => {
    const inner = new MessageChannel();
    started.ports.push(inner.port1);
    relay(rpc, inner.port1, isolated ? new Uint8Array(new SharedArrayBuffer(1)) : undefined);
    worker.postMessage(names.connect, [inner.port2]);
  };

  const start = async (id: number, assets: string, files: MessagePort, prestart: string | undefined, core: string | undefined): Promise<void> => {
    workers.set(id, { ports: [files] });
    if (!opaque || script === undefined || bootstrap === undefined) {
      exit(id, opaque ? "the Pyodide hosts' frame has no worker script" : "the Pyodide hosts' frame isn't in an opaque origin");
      return;
    }
    const blob = await blobWorkers;
    const started = workers.get(id);
    if (started === undefined) {
      return;
    }
    let worker: Worker;
    try {
      if (blob) {
        worker = new Worker(bootstrap, { name: 'pyodide' });
      } else {
        dataModule ??= dataURL(script);
        worker = new Worker(dataModule, { type: 'module', name: 'pyodide' });
      }
    } catch (err) {
      exit(id, err instanceof Error ? err.message : String(err));
      return;
    }
    started.worker = worker;
    worker.addEventListener('error', (event) => {
      event.preventDefault();
      exit(id, event.message || "the Pyodide host's worker failed");
    });
    worker.addEventListener('message', ({ data }) => {
      if (data === names.loaded) {
        port.postMessage({ type: 'loaded', id } satisfies FromFrame);
      }
    });
    worker.postMessage({ type: names.relay, assets, ...(!blob && { scripts: 'data' }), ...(typeof core === 'string' && { core }) }, [files]);
    if (prestart !== undefined) {
      worker.postMessage({ kind: names.prestart, assets: prestart });
    }
    if (started.rpc !== undefined) {
      connect(started, worker, started.rpc);
      started.rpc = undefined;
    }
  };

  port.onmessage = (event: MessageEvent<ToFrame | null>) => {
    const data = event.data;
    if (data?.type === 'script' && bootstrap === undefined) {
      script = data.text;
      const module = URL.createObjectURL(new Blob([data.text], { type: 'text/javascript' }));
      // Holds the messages that come before the module has loaded, and then gives them to it. It
      // also hides importScripts, which Chromium's workers inherit, since Pyodide 314 tells a
      // classic worker by it and refuses to start in one: the host imports only modules.
      const source = `'use strict';
self.importScripts = undefined;
const held = [];
const hold = (event) => held.push(event);
self.addEventListener('message', hold);
import(${JSON.stringify(module)}).then(() => {
  self.removeEventListener('message', hold);
  for (const event of held) {
    self.dispatchEvent(new MessageEvent('message', { data: event.data, ports: [...event.ports] }));
  }
}, (error) => setTimeout(() => {
  throw error;
}));
`;
      bootstrap = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    } else if (data?.type === 'start' && event.ports.length === 1) {
      void start(data.id, data.assets, event.ports[0]!, data.prestart, data.core);
    } else if (data?.type === 'connect' && event.ports.length === 1) {
      const rpc = event.ports[0]!;
      const started = workers.get(data.id);
      if (started === undefined) {
        rpc.close();
      } else if (started.worker === undefined) {
        started.ports.push(rpc);
        started.rpc = rpc;
      } else {
        started.ports.push(rpc);
        connect(started, started.worker, rpc);
      }
    } else if (data?.type === 'terminate') {
      const started = workers.get(data.id);
      started?.worker?.terminate();
      started?.ports.forEach((p) => p.close());
      workers.delete(data.id);
    }
  };
  port.postMessage({ type: 'ready', opaque, isolated } satisfies FromFrame);
}

/** The frame's program, which the window sends with LOAD: hostWorkers on the port the bootstrap leaves. */
export const FRAME_PROGRAM = `(${hostWorkers.toString()})(self[${JSON.stringify(PORT_GLOBAL)}], ${JSON.stringify(NAMES)});\n`;
