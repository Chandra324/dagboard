// A browser for the Service Worker's tests, in Node: one origin's caches (caches.ts), a server
// that holds the files releases name, the clients that are open, and the Service Worker's events,
// dispatched as the browser does and settled with everything they wait on.

import { createHash } from 'node:crypto';
import { expect } from 'vitest';
import { formatRelease, releaseId } from '../build/release.ts';
import { RELEASE_FORMAT, releaseChannel, type Release, type ReleaseReady, type ReleaseStatus } from '../src/protocol.ts';
import { type Extendable, type ReleaseFetchEvent, type ReleaseMessageEvent, type ServiceWorkerScope, startServiceWorker } from '../src/service-worker.ts';
import { MemoryCacheStorage } from './caches.ts';

export interface FixtureFile {
  body: string | Uint8Array;
  immutable?: boolean;
  install?: boolean;
  lazy?: boolean;
}

/** A release made in memory, with its files' bodies. */
export interface Fixture {
  release: Release;
  bodies: Map<string, Uint8Array>;
}

/** A release of `files`, by path, marked as writeRelease marks them: by default mutable and installed. */
export function fixture(
  files: Record<string, FixtureFile | string>,
  { build = 'test', schema = 2, fallbacks, pages }: { build?: string; schema?: number; fallbacks?: Record<string, string>; pages?: string[] } = {},
): Fixture {
  const bodies = new Map<string, Uint8Array>();
  const listed = Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, file]) => {
    const { body, immutable = false, install = true, lazy = false } = typeof file === 'string' ? { body: file } : file;
    const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
    bodies.set(path, bytes);
    return { path, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), immutable, install, ...(lazy ? { lazy } : {}) };
  });
  return { release: { format: RELEASE_FORMAT, id: releaseId(listed), build, schema, files: listed, ...(fallbacks && { fallbacks }), ...(pages && { pages }) }, bodies };
}

interface Served {
  body: Uint8Array;
  headers: Record<string, string>;
}

/**
 * The host: files by path from the origin, and other origins' by URL, such as a release's external
 * files, and the requests it gets, by path or by URL. `down` lists the other origins that fail.
 */
export class Server {
  readonly files = new Map<string, Served>();
  readonly requests: { path: string; cache: RequestCache | undefined; mode?: RequestMode }[] = [];
  readonly down = new Set<string>();
  offline = false;
  private readonly origin: string;

  constructor(origin = 'https://app.test') {
    this.origin = origin;
  }

  /** Serves a release's files, external ones at their URLs, and its release.json. */
  publish({ release, bodies }: Fixture, base = '/'): void {
    for (const [path, body] of bodies) {
      this.serve(path.startsWith('https://') ? path : base + path, body);
    }
    this.serve(`${base}release.json`, formatRelease(release), { 'content-type': 'application/json' });
  }

  serve(path: string, body: string | Uint8Array, headers: Record<string, string> = {}): void {
    this.files.set(path, { body: typeof body === 'string' ? new TextEncoder().encode(body) : body, headers });
  }

  /** How many requests reached it for `path`. */
  count(path: string): number {
    return this.requests.filter((request) => request.path === path).length;
  }

  fetch = async (input: Request | string, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const path = url.origin === this.origin ? url.pathname : url.href;
    this.requests.push({ path, cache: init?.cache ?? (typeof input === 'string' ? undefined : input.cache), ...(init?.mode !== undefined && { mode: init.mode }) });
    if (this.offline || this.down.has(url.origin)) {
      throw new TypeError('Failed to fetch');
    }
    const file = this.files.get(path);
    return file ? new Response(file.body.slice(), { headers: file.headers }) : new Response('Not Found', { status: 404 });
  };
}

/** What a request got, and whether the Service Worker answered it or left it to the network. */
export interface Answer {
  response: Response;
  handled: boolean;
}

export interface BrowserOptions {
  scope?: string;
  /** The Service Worker as dist/sw.js holds it, run as a classic script. Default: the module itself. */
  script?: string;
}

type Listener = (event: never) => void;

export class Browser {
  readonly scope: string;
  readonly caches = new MemoryCacheStorage();
  readonly server: Server;
  /** The clients clients.matchAll() lists. */
  readonly clients = new Set<string>();
  /** What the Service Worker posted on its BroadcastChannel. */
  readonly announced: ReleaseReady[] = [];
  time = 0;
  claims = 0;
  skips = 0;
  private listeners = new Map<string, Listener[]>();
  // The work the Service Worker runs that holds no event (background())
  private work: Promise<unknown>[] = [];
  private readonly channel: BroadcastChannel;
  private readonly script: string | undefined;
  private windows = 0;

  constructor({ scope = 'https://app.test/', script }: BrowserOptions = {}) {
    this.scope = scope;
    this.server = new Server(new URL(scope).origin);
    this.script = script;
    this.channel = new BroadcastChannel(releaseChannel(scope));
    this.channel.onmessage = (event: MessageEvent<ReleaseReady>) => this.announced.push(event.data);
    this.start();
  }

  /** Starts the Service Worker again, as the browser does after stopping an idle one: only the caches remain. */
  start(): void {
    this.listeners = new Map();
    // A stopped Service Worker's work stops with it
    this.work = [];
    const sw: ServiceWorkerScope = {
      registration: { scope: this.scope },
      caches: this.caches,
      clients: {
        matchAll: async () => [...this.clients].map((id) => ({ id })),
        claim: async () => {
          this.claims++;
        },
      },
      fetch: (input, init) => this.server.fetch(input, init),
      skipWaiting: async () => {
        this.skips++;
      },
      addEventListener: (type: string, listener: Listener) => {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
      },
      background: (work) => {
        this.work.push(work);
      },
    };
    if (this.script === undefined) {
      startServiceWorker(sw, { now: () => this.time });
    } else {
      new Function('self', this.script)(sw);
    }
  }

  /** Installs and activates the Service Worker, as its registration does, and waits for what activating started. */
  async register(): Promise<void> {
    await this.activate();
    await this.idle();
  }

  /** Installs and activates the Service Worker, until the activate event settles: what it started may still run. */
  async activate(): Promise<void> {
    await this.extendable('install', {});
    await this.extendable('activate', {});
  }

  /** Waits for the work the Service Worker runs that holds no event, as a browser runs it while the Service Worker handles events. */
  async idle(): Promise<void> {
    await settle(this.work);
  }

  /** Opens a window at `path`, as a new tab or a reload does: a navigation, and a new client. */
  async open(path = '/'): Promise<Answer & { id: string }> {
    const id = `window-${++this.windows}`;
    const answer = await this.fetch(path, { mode: 'navigate', resultingClientId: id });
    this.clients.add(id);
    return { ...answer, id };
  }

  close(id: string): void {
    this.clients.delete(id);
  }

  /** A request from the client `clientId`. A worker's script names the worker's client as `resultingClientId`. */
  async fetch(path: string, { clientId = '', resultingClientId = '', method = 'GET', mode }: { clientId?: string; resultingClientId?: string; method?: string; mode?: 'navigate' } = {}): Promise<Answer> {
    const request = new Request(new URL(path, this.scope), { method });
    if (mode) {
      // Request's constructor refuses navigate
      Object.defineProperty(request, 'mode', { value: mode });
    }
    let responded: Promise<Response> | undefined;
    let dispatching = true;
    const event = {
      request, clientId, resultingClientId,
      respondWith: (response: Promise<Response>) => {
        if (!dispatching || responded) {
          throw new Error('respondWith() is called once, while the event is dispatched');
        }
        responded = response;
      },
    };
    const pending = this.dispatch<ReleaseFetchEvent>('fetch', event);
    dispatching = false;
    const response = responded ? await responded : await this.server.fetch(request);
    await settle(pending);
    return { response, handled: responded !== undefined };
  }

  /** What the window `clientId` hears when it asks the Service Worker, as releaseStatus() asks, once what it started has settled. */
  async ask(clientId: string, type: 'mq-release:status' | 'mq-release:check' = 'mq-release:status'): Promise<ReleaseStatus> {
    const answers: unknown[] = [];
    await this.post(clientId, { type }, [{ postMessage: (status: unknown) => answers.push(status) }]);
    expect(answers).toHaveLength(1);
    return answers[0] as ReleaseStatus;
  }

  /** Posts `data` to the Service Worker from the client `clientId`, and settles what it does. */
  async post(clientId: string, data: unknown, ports: { postMessage(message: unknown): void }[]): Promise<void> {
    await settle(this.dispatch<ReleaseMessageEvent>('message', { data, source: { id: clientId }, ports }));
  }

  /** The release caches the Service Worker holds, by id. */
  releaseCaches(): Map<string, string[]> {
    const prefix = `mq-release:${this.scope}:`;
    return new Map([...this.caches.caches].filter(([name]) => name.startsWith(prefix)).map(([name, cache]) => [name.slice(prefix.length), cache.urls()]));
  }

  /** Waits for the BroadcastChannel's messages, which Node delivers on a later turn. */
  async heard(count: number): Promise<ReleaseReady[]> {
    for (let i = 0; i < 100 && this.announced.length < count; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    return this.announced;
  }

  dispose(): void {
    this.channel.close();
  }

  private async extendable(type: 'install' | 'activate', event: object): Promise<void> {
    await settle(this.dispatch<Extendable>(type, event));
  }

  // Dispatches an event with waitUntil(), synchronously, and gives what it waits on, to settle
  private dispatch<E extends Extendable>(type: string, event: Omit<E, 'waitUntil'>): Promise<unknown>[] {
    const pending: Promise<unknown>[] = [];
    const full = { ...event, waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as unknown as E;
    for (const listener of this.listeners.get(type) ?? []) {
      (listener as (event: E) => void)(full);
    }
    return pending;
  }
}

// Waits for every promise, including those added while waiting, as the browser keeps the Service
// Worker alive for them. Their failures are the Service Worker's to report.
async function settle(pending: Promise<unknown>[]): Promise<void> {
  for (let i = 0; i < pending.length; i++) {
    await pending[i].catch(() => undefined);
  }
}

/** The text of a response. */
export const text = (answer: Answer): Promise<string> => answer.response.text();
