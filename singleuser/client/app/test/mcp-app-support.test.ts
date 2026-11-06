// Whether the AI client's frame can run bricks. The probe program, as the hosts' frame runs
// it, with a fake Worker that runs the worker's text: it answers no problem where a worker compiles
// WebAssembly, the problem where it can't, tries a data: URL where a blob: one doesn't start, and
// says when no worker starts. frameProblem, with a fake document whose frame runs the program:
// WebAssembly, the page's worker, the hosts' frame, which may not load, not answer, or be refused
// by the client's policy, and its answer.
import { resolveObjectURL } from 'node:buffer';
import { FRAME_LOAD, PORT_GLOBAL } from '@microquant/pyodide-host/frame-document';
import { afterEach, describe, expect, it } from 'vitest';
import { frameProblem, PROBE_PROGRAM, PROBLEMS } from '../src/mcp-app/support.ts';

let ports: MessagePort[] = [];
afterEach(() => {
  ports.forEach((port) => port.close());
  ports = [];
});

// A worker's text, from its blob: or data: URL
async function workerText(url: string): Promise<string> {
  if (url.startsWith('data:text/javascript,')) {
    return decodeURIComponent(url.slice('data:text/javascript,'.length));
  }
  return resolveObjectURL(url)!.text();
}

interface FakeWorkers {
  /** Throws for a URL with this scheme, as WebKit does for blob: in the hosts' frame. */
  throwsFor?: string;
  /** Fails with an error event for a URL with this scheme, as a policy that refuses it does. */
  failsFor?: string;
  /** What `WebAssembly` is in the worker. */
  webAssembly?: unknown;
}

// A Worker class that runs a worker's text in this process, and the URLs it was given
function fakeWorker({ throwsFor, failsFor, webAssembly = WebAssembly }: FakeWorkers) {
  const started: string[] = [];
  class Worker {
    onmessage?: (event: { data: unknown }) => void;
    onerror?: (event: { preventDefault(): void }) => void;
    terminated = false;

    constructor(url: string) {
      started.push(url.split(':')[0]!);
      if (throwsFor !== undefined && url.startsWith(`${throwsFor}:`)) {
        throw new Error('refused');
      }
      // After the caller has set its listeners, as a worker answers
      void (async () => {
        await Promise.resolve();
        if (failsFor !== undefined && url.startsWith(`${failsFor}:`)) {
          this.onerror?.({ preventDefault: () => {} });
          return;
        }
        const text = await workerText(url);
        new Function('postMessage', 'WebAssembly', text)((data: unknown) => this.onmessage?.({ data }), webAssembly);
      })();
    }

    terminate() {
      this.terminated = true;
    }
  }
  return { Worker, started };
}

// What the probe program answers on its port, run with `workers`
function probe(workers: FakeWorkers = {}) {
  const channel = new MessageChannel();
  ports.push(channel.port1, channel.port2);
  const answer = new Promise<unknown>((resolve) => {
    channel.port1.onmessage = ({ data }) => resolve(data);
  });
  const { Worker, started } = fakeWorker(workers);
  new Function('window', 'Worker', PROBE_PROGRAM)({ [PORT_GLOBAL]: channel.port2 }, Worker);
  return { answer, started };
}

const refusing = { Module: function Module() { throw new Error('Refused to compile or instantiate WebAssembly module'); } };

describe("the probe in the hosts' frame", () => {
  it('answers no problem where a worker compiles WebAssembly', async () => {
    const { answer, started } = probe();
    await expect(answer).resolves.toEqual({});
    expect(started).toEqual(['blob']);
  });

  it("answers webassembly where the worker can't compile it", async () => {
    await expect(probe({ webAssembly: refusing }).answer).resolves.toEqual({ problem: 'webassembly' });
  });

  it("starts the worker from a data: URL where a blob: one doesn't start", async () => {
    const thrown = probe({ throwsFor: 'blob' });
    await expect(thrown.answer).resolves.toEqual({});
    expect(thrown.started).toEqual(['blob', 'data']);
    const failed = probe({ failsFor: 'blob' });
    await expect(failed.answer).resolves.toEqual({});
    expect(failed.started).toEqual(['blob', 'data']);
  });

  it('answers worker where none starts', async () => {
    await expect(probe({ failsFor: 'blob', throwsFor: 'data' }).answer).resolves.toEqual({ problem: 'worker' });
  });
});

type FrameBehaviour = 'answers' | 'silent' | 'no-load' | 'refused';

// A document whose frame runs the probe program on FRAME_LOAD, or does as `behaviour` says
function fakeDocument(behaviour: FrameBehaviour, workers: FakeWorkers = {}) {
  const listeners = new Map<string, Set<(event: Event) => void>>();
  const frames: FakeFrame[] = [];
  class FakeFrame {
    attributes = new Map<string, string>();
    src = '';
    title = '';
    hidden = false;
    removed = false;
    loadListeners: (() => void)[] = [];
    contentWindow = {
      postMessage: (data: { type: string; program: string }, _origin: string, [port]: MessagePort[]) => {
        ports.push(port!);
        if (behaviour === 'answers' && data.type === FRAME_LOAD) {
          const { Worker } = fakeWorker(workers);
          new Function('window', 'Worker', data.program)({ [PORT_GLOBAL]: port }, Worker);
        }
      },
    };

    setAttribute(name: string, value: string) {
      this.attributes.set(name, value);
    }

    addEventListener(_type: 'load', listener: () => void) {
      this.loadListeners.push(listener);
    }

    remove() {
      this.removed = true;
    }
  }
  const document = {
    createElement: () => {
      const frame = new FakeFrame();
      frames.push(frame);
      return frame;
    },
    body: {
      append: (frame: FakeFrame) => {
        if (behaviour === 'refused') {
          const violation = Object.assign(new Event('securitypolicyviolation'), { effectiveDirective: 'frame-src' });
          listeners.get('securitypolicyviolation')?.forEach((listener) => listener(violation));
        }
        if (behaviour !== 'no-load') {
          setTimeout(() => frame.loadListeners.forEach((listener) => listener()));
        }
      },
    },
    addEventListener: (type: string, listener: (event: Event) => void) => {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    },
    removeEventListener: (type: string, listener: (event: Event) => void) => listeners.get(type)?.delete(listener),
  };
  return { document: document as unknown as Document, frames, listeners };
}

// A page's worker that answers, or fails
const pageWorker = (runs: boolean | 'throws') => () => {
  if (runs === 'throws') {
    throw new Error('refused');
  }
  const target = new EventTarget();
  setTimeout(() => target.dispatchEvent(runs ? new MessageEvent('message', { data: 0 }) : new Event('error', { cancelable: true })));
  return Object.assign(target, { terminate: () => {} }) as unknown as Worker;
};

const HOSTS = { frame: 'blob:https://claude.test/hosts', sandboxed: true };

describe('frameProblem', () => {
  it("finds none where the page starts a worker and the hosts' frame's worker compiles WebAssembly, and leaves no frame", async () => {
    const { document, frames, listeners } = fakeDocument('answers');
    await expect(frameProblem({ hosts: HOSTS, document, startWorker: pageWorker(true) })).resolves.toBeUndefined();
    expect(frames).toHaveLength(1);
    expect(frames[0]).toMatchObject({ src: HOSTS.frame, hidden: true, removed: true });
    expect(frames[0]!.attributes.get('sandbox')).toBe('allow-scripts');
    expect(listeners.get('securitypolicyviolation')?.size).toBe(0);
  });

  it("opens the hosts' frame with no sandbox attribute where its header sandboxes it", async () => {
    const { document, frames } = fakeDocument('answers');
    await frameProblem({ hosts: { frame: 'https://app.test/pyodide-frame.html', sandboxed: false }, document, startWorker: pageWorker(true) });
    expect(frames[0]!.attributes.has('sandbox')).toBe(false);
  });

  it('says this browser runs no WebAssembly', async () => {
    const { document, frames } = fakeDocument('answers');
    await expect(frameProblem({ hosts: HOSTS, document, startWorker: pageWorker(true), webAssembly: null })).resolves.toBe(PROBLEMS.webAssembly);
    expect(frames).toHaveLength(0);
  });

  it("says the page starts no worker, whether it throws, fails or doesn't answer", async () => {
    for (const startWorker of [pageWorker('throws'), pageWorker(false), () => Object.assign(new EventTarget(), { terminate: () => {} }) as unknown as Worker]) {
      const { document } = fakeDocument('answers');
      await expect(frameProblem({ hosts: HOSTS, document, startWorker, milliseconds: 20 })).resolves.toBe(PROBLEMS.pageWorker);
    }
  });

  it("says the hosts' frame doesn't start where it doesn't load, doesn't answer, or the client's policy refuses it", async () => {
    for (const behaviour of ['no-load', 'silent', 'refused'] as const) {
      const { document, frames } = fakeDocument(behaviour);
      await expect(frameProblem({ hosts: HOSTS, document, startWorker: pageWorker(true), milliseconds: behaviour === 'refused' ? 60_000 : 20 })).resolves.toBe(PROBLEMS.hostsFrame);
      expect(frames[0]!.removed).toBe(true);
    }
  });

  it("says what the hosts' frame lacks: a worker, or WebAssembly in one", async () => {
    const noWorker = fakeDocument('answers', { failsFor: 'blob', throwsFor: 'data' });
    await expect(frameProblem({ hosts: HOSTS, document: noWorker.document, startWorker: pageWorker(true) })).resolves.toBe(PROBLEMS.hostsWorker);
    const noWasm = fakeDocument('answers', { webAssembly: refusing });
    await expect(frameProblem({ hosts: HOSTS, document: noWasm.document, startWorker: pageWorker(true) })).resolves.toBe(PROBLEMS.hostsWebAssembly);
  });
});
