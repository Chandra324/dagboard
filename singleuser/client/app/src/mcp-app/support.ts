// Whether the AI client's frame can run bricks: Pyodide needs WebAssembly, the
// monoserver a worker from a blob: URL in the page, and the Pyodide hosts their frame, a blob:
// document in an opaque origin, which starts their workers from blob: URLs, or data: URLs in
// WebKit, where they compile WebAssembly (pyodide-frame.ts, foreign-page.ts). A client's frame
// policy may refuse any of these, as the MCP Apps extension's default does with `frame-src 'none'`.
// So before the app runs a call, it starts a worker in the page, then opens the hosts' own frame
// document, with its policy, and has it start a worker that compiles a WebAssembly module: what
// the hosts do, without Pyodide. Where one fails, the app runs nothing, and the model and the user
// get the link that opens the call's page at dagboard.ai (runner.ts `cantRun`). Without
// cross-origin isolation the hosts get no interrupt buffer, which costs only speed: a cancelled
// brick's worker is replaced rather than interrupted.
import { FRAME_LOAD, PORT_GLOBAL } from '@microquant/pyodide-host/frame-document';

/** How long each step of the check may take, by default. */
const CHECK_MILLISECONDS = 15_000;

/** What the frame lacks, as `frameProblem` says it, after "since". */
export const PROBLEMS = {
  webAssembly: 'this browser runs no WebAssembly',
  pageWorker: "this client's frame starts no worker from a blob: URL, which dagboard.ai's own runs in",
  hostsFrame: "this client's frame shows no frame from a blob: URL, which Python runs in",
  hostsWorker: "this client's frame starts no worker in Python's frame",
  hostsWebAssembly: "this client's frame compiles no WebAssembly, which Python needs",
} as const;

// The smallest WebAssembly module: its magic number and version
const MODULE = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

// The worker the probe starts in the hosts' frame: it compiles the module, as Pyodide does
const PROBE_WORKER = `postMessage((() => {
  try {
    new WebAssembly.Module(new Uint8Array(${JSON.stringify(MODULE)}));
    return 'ok';
  } catch {
    return 'webassembly';
  }
})());`;

/**
 * The program the hosts' frame runs for the check, as it runs the hosts' (FRAME_LOAD): it starts
 * PROBE_WORKER from a blob: URL, or else a data: URL, as the hosts' frame does in WebKit, and
 * answers on the port it got `{}`, or the problem: `worker` or `webassembly`.
 */
export const PROBE_PROGRAM = `(() => {
  'use strict';
  const port = window[${JSON.stringify(PORT_GLOBAL)}];
  const code = ${JSON.stringify(PROBE_WORKER)};
  const start = (urls) => {
    const [url, ...rest] = urls;
    const next = () => (rest.length > 0 ? start(rest) : port.postMessage({ problem: 'worker' }));
    let worker;
    try {
      worker = new Worker(url);
    } catch {
      next();
      return;
    }
    worker.onmessage = ({ data }) => {
      worker.terminate();
      port.postMessage(data === 'ok' ? {} : { problem: 'webassembly' });
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      next();
    };
  };
  start([URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), 'data:text/javascript,' + encodeURIComponent(code)]);
})();`;

interface FrameCheckOptions {
  /** The hosts' frame: its URL, and whether the `sandbox` attribute sandboxes it, as workers.ts opens it (hostsFrame). */
  hosts: { frame: string; sandboxed: boolean };
  /** Where the probe's frame goes. Default: the window's document. */
  document?: Document;
  /** Starts the page's worker, which answers a message once it runs. Default: a module worker from a blob: URL, as the monoserver's starts. */
  startWorker?: () => Worker;
  /** Default: CHECK_MILLISECONDS. */
  milliseconds?: number;
  /** Default: the window's. */
  webAssembly?: unknown;
}

const blobModuleWorker = (): Worker =>
  new Worker(URL.createObjectURL(new Blob(['postMessage(0);'], { type: 'text/javascript' })), { type: 'module', name: 'check' });

// `promise`'s value, or `otherwise` once `milliseconds` pass
function within<T>(promise: Promise<T>, milliseconds: number, otherwise: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(otherwise), milliseconds);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// Whether a worker that `start` starts runs, and answers
function workerRuns(start: () => Worker): Promise<boolean> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = start();
    } catch {
      resolve(false);
      return;
    }
    worker.addEventListener('message', () => {
      worker.terminate();
      resolve(true);
    });
    worker.addEventListener('error', (event) => {
      event.preventDefault();
      worker.terminate();
      resolve(false);
    });
  });
}

// What the hosts' frame says of PROBE_PROGRAM: undefined for no problem, or the problem's key
async function probeHostsFrame({ frame, sandboxed }: FrameCheckOptions['hosts'], document: Document, milliseconds: number): Promise<keyof typeof PROBLEMS | undefined> {
  const iframe = document.createElement('iframe');
  if (sandboxed) {
    iframe.setAttribute('sandbox', 'allow-scripts');
  }
  iframe.src = frame;
  iframe.title = 'dagboard.ai checks this frame';
  iframe.hidden = true;
  const channel = new MessageChannel();
  // The client's policy refusing the frame, which the page hears at once, rather than once the
  // frame's error page doesn't answer
  let refuse = (): void => {};
  const refused = new Promise<'hostsFrame'>((resolve) => {
    refuse = () => resolve('hostsFrame');
  });
  const violated = (event: Event) => {
    if ((event as SecurityPolicyViolationEvent).effectiveDirective === 'frame-src') {
      refuse();
    }
  };
  document.addEventListener('securitypolicyviolation', violated);
  try {
    const loaded = new Promise<boolean>((resolve) => iframe.addEventListener('load', () => resolve(true), { once: true }));
    document.body.append(iframe);
    if (!(await within(loaded, milliseconds, false)) || iframe.contentWindow === null) {
      return 'hostsFrame';
    }
    const answered = new Promise<{ problem?: string }>((resolve) => {
      channel.port1.onmessage = ({ data }: MessageEvent<{ problem?: string }>) => resolve(data);
    });
    iframe.contentWindow.postMessage({ type: FRAME_LOAD, program: PROBE_PROGRAM }, '*', [channel.port2]);
    // A frame the client's policy refused loads as an error page, which never answers
    const answer = await within<{ problem?: string } | 'hostsFrame' | undefined>(Promise.race([answered, refused]), milliseconds, undefined);
    if (answer === undefined || answer === 'hostsFrame') {
      return 'hostsFrame';
    }
    return answer.problem === 'worker' ? 'hostsWorker' : answer.problem === 'webassembly' ? 'hostsWebAssembly' : undefined;
  } finally {
    document.removeEventListener('securitypolicyviolation', violated);
    channel.port1.close();
    iframe.remove();
  }
}

/**
 * Why this frame can't run bricks, as PROBLEMS says it, or undefined when it can: WebAssembly, a
 * worker in the page, and in the hosts' frame a worker that compiles WebAssembly.
 */
export async function frameProblem({
  hosts, document = globalThis.document, startWorker = blobModuleWorker, milliseconds = CHECK_MILLISECONDS,
  webAssembly = (globalThis as { WebAssembly?: unknown }).WebAssembly,
}: FrameCheckOptions): Promise<string | undefined> {
  if (typeof webAssembly !== 'object' || webAssembly === null) {
    return PROBLEMS.webAssembly;
  }
  if (!(await within(workerRuns(startWorker), milliseconds, false))) {
    return PROBLEMS.pageWorker;
  }
  const problem = await probeHostsFrame(hosts, document, milliseconds);
  return problem === undefined ? undefined : PROBLEMS[problem];
}
