// The app's Service Worker, which build/bundle.ts turns into dist/sw.js, one classic
// script that calls startServiceWorker(self). It precaches each release that release.json names
// into a cache of its own, and a navigation gets the newest ready release, so a tab switches when
// it reloads and never mid-session. A window keeps its release's files while it's open. A
// release's external files, outside the app's origin, such as Pyodide's own on jsDelivr,
// are precached and served by their URLs, in CORS mode, from a folder's fallback where the first
// fails. Anything else goes to the network untouched, as do Firebase Hosting's reserved pages
// under /__/, such as the subscribers' sign-in's /__/auth/ handler and frame, and the
// host's own pages that the release names, such as the site's docs, even when they're
// navigations.
//
// What it knows lives in the Cache API, since a Service Worker is stopped when idle: each ready
// release's cache holds its files and its release.json, the last thing put in it; a state cache
// holds which release navigations get, the highest schema served, and which release each client
// runs. It reads them at start.

import {
  INDEX_FILE, isExternal, isHostPage, parseRelease, RELEASE_FILE, releaseChannel, releaseInfo, type Release, type ReleaseFile, type ReleaseInfo, type ReleaseReady,
  type ReleaseRequest, type ReleaseStatus,
} from './protocol.ts';

/** What the Service Worker uses of its global scope: ServiceWorkerGlobalScope has it, and tests fake it. */
export interface ServiceWorkerScope {
  readonly registration: { readonly scope: string };
  readonly caches: CacheStorage;
  readonly clients: {
    matchAll(options: ClientQueryOptions): Promise<readonly { readonly id: string }[]>;
    claim(): Promise<void>;
  };
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: Extendable) => void): void;
  addEventListener(type: 'fetch', listener: (event: ReleaseFetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: ReleaseMessageEvent) => void): void;
  /**
   * Given the work that holds no event, such as the precache that activating starts: the browser
   * runs it while it has the Service Worker's events to handle. Tests fake it to wait for that work.
   */
  background?(work: Promise<void>): void;
}

/** What it uses of an ExtendableEvent. */
export interface Extendable {
  waitUntil(promise: Promise<unknown>): void;
}

/** What it reads of a FetchEvent. */
export interface ReleaseFetchEvent extends Extendable {
  readonly request: Request;
  readonly clientId: string;
  readonly resultingClientId: string;
  respondWith(response: Promise<Response>): void;
}

/** What it reads of an ExtendableMessageEvent. */
export interface ReleaseMessageEvent extends Extendable {
  readonly data: unknown;
  readonly source: unknown;
  readonly ports: readonly { postMessage(message: unknown): void }[];
}

interface ServiceWorkerOptions {
  /** The clock. Default: Date.now. */
  now?: () => number;
}

/** Firebase Hosting's reserved paths, at the host's root, which it serves itself. */
const RESERVED = '/__/';

/** How many files a release's precache fetches or copies at once. */
const CONCURRENCY = 6;

/**
 * How long a client that a navigation or a worker's script request names keeps its release
 * before it's seen running: until it makes a request, or clients.matchAll() lists it, which it
 * does only once the client runs. Once seen, a client keeps its release until it's gone.
 */
export const NEW_CLIENT_GRACE = 5 * 60_000;

interface State {
  /** The release navigations get: the newest that release.json named and that became ready. */
  current: string | null;
  /** The highest schema of a release a navigation got. */
  maxSchema: number;
  /** The release each client runs, by client id, with when it was named and whether it was seen running. */
  clients: Record<string, { release: string; since: number; listed?: boolean }>;
}

// A ready release, with its files by URL
interface Known {
  release: Release;
  cache: string;
  files: Map<string, ReleaseFile>;
}

// A request a release lists: the file, and the release to cache it in
interface Hit {
  file: ReleaseFile;
  home: Known;
}

/** Listens to the Service Worker's events on `sw`. */
export function startServiceWorker(sw: ServiceWorkerScope, { now = Date.now }: ServiceWorkerOptions = {}): void {
  const scope = sw.registration.scope;
  const scopePath = new URL(scope).pathname;
  const origin = new URL(scope).origin;
  const prefix = `mq-release:${scope}:`;
  const stateCache = `mq-release-state:${scope}`;
  const stateUrl = new URL('mq-release-state.json', scope).href;
  const manifestUrl = new URL(RELEASE_FILE, scope).href;
  const indexUrl = new URL(INDEX_FILE, scope).href;
  const urlOf = (file: ReleaseFile): string => (isExternal(file.path) ? file.path : new URL(file.path, scope).href);

  let state: State = { current: null, maxSchema: 0, clients: {} };
  const known = new Map<string, Known>();
  const installing = new Set<string>();
  let loaded = false;
  let loading: Promise<void> | undefined;
  let checking: Promise<void> | undefined;
  let filling: { release: Known; done: Promise<void> } | undefined;
  const complete = new Set<string>();
  let saving: Promise<void> = Promise.resolve();

  const remember = (release: Release): Known => {
    const entry = { release, cache: prefix + release.id, files: new Map(release.files.map((file) => [urlOf(file), file])) };
    known.set(release.id, entry);
    return entry;
  };
  const current = (): Known | undefined => (state.current === null ? undefined : known.get(state.current));
  const infoOf = (id: string | undefined): ReleaseInfo | null => {
    const entry = id === undefined ? undefined : known.get(id);
    return entry ? releaseInfo(entry.release) : null;
  };

  // Reads the state and the ready releases, once per start. It never rejects: what it can't
  // read is a release it doesn't have.
  function load(): Promise<void> {
    loading ??= (async () => {
      try {
        const stored = await sw.caches.match(stateUrl, { cacheName: stateCache });
        if (stored) {
          state = readState(await stored.json());
        }
        for (const name of await sw.caches.keys()) {
          // A cache without its release.json is one whose precache stopped, which cleanup() drops
          const manifest = name.startsWith(prefix) ? await sw.caches.match(manifestUrl, { cacheName: name }) : undefined;
          if (manifest) {
            remember(parseRelease(await manifest.json()));
          }
        }
      } catch (error) {
        warn('reading the caches', error);
      }
      if (!current()) {
        state.current = null;
      }
      loaded = true;
    })();
    return loading;
  }

  function save(): Promise<void> {
    const body = JSON.stringify(state);
    saving = saving.then(async () => {
      const cache = await sw.caches.open(stateCache);
      await cache.put(stateUrl, new Response(body, { headers: { 'content-type': 'application/json' } }));
    }).catch((error: unknown) => warn('saving the state', error));
    return saving;
  }

  // Names the release a new client runs
  function adopt(clientId: string, release: Known): Promise<void> {
    state.clients[clientId] = { release: release.release.id, since: now() };
    return save();
  }

  // A client that makes a request runs, as clients.matchAll() would list it
  function running(clientId: string): Promise<void> | undefined {
    const client = state.clients[clientId];
    if (client === undefined || client.listed) {
      return undefined;
    }
    client.listed = true;
    return save();
  }

  // The release a client runs, if a navigation of ours started it
  const releaseOf = (clientId: string): Known | undefined => {
    const entry = clientId ? state.clients[clientId] : undefined;
    return entry && known.get(entry.release);
  };

  // What a release lists at `url`: the client's own release, or, for a client the network
  // served, an immutable name that any release lists
  function lookup(url: string, clientId: string): Hit | undefined {
    const own = releaseOf(clientId);
    if (own) {
      const file = own.files.get(url);
      return file && { file, home: own };
    }
    const candidates = [current(), ...known.values()];
    for (const home of candidates) {
      const file = home?.files.get(url);
      if (home && file?.immutable) {
        return { file, home };
      }
    }
    return undefined;
  }

  // The cached copy of a hit: from its release's cache, or for an immutable name from any
  // release's that lists the same file under it. What the caches can't give comes from the
  // network, as with no Service Worker.
  async function cached(url: string, { file, home }: Hit): Promise<Response | undefined> {
    const homes = file.immutable ? [home, ...[...known.values()].filter((other) => other !== home)] : [home];
    try {
      for (const other of homes) {
        if (other.files.get(url)?.sha256 === file.sha256) {
          const response = await sw.caches.match(url, { cacheName: other.cache });
          if (response) {
            return response;
          }
        }
      }
    } catch (error) {
      warn(file.path, error);
    }
    return undefined;
  }

  // Serves a hit from the caches, or from the network, keeping what the network gives once it
  // matches release.json
  async function respond(request: Request, url: string, hit: Hit, event: Extendable): Promise<Response> {
    const response = await cached(url, hit);
    if (response) {
      return response;
    }
    const fetched = await sw.fetch(request);
    if (fetched.ok) {
      event.waitUntil(keep(hit, url, fetched.clone()));
    }
    return fetched;
  }

  async function keep({ file, home }: Hit, url: string, response: Response): Promise<void> {
    try {
      const body = await verified(file, response);
      if (known.get(home.release.id) === home && (await sw.caches.has(home.cache))) {
        await (await sw.caches.open(home.cache)).put(url, body);
      }
    } catch (error) {
      warn(file.path, error);
    }
  }

  async function navigate(event: ReleaseFetchEvent): Promise<Response> {
    await load();
    const release = current();
    if (!release) {
      return sw.fetch(event.request);
    }
    // A listed file opens as itself, the host's own pages as the host serves them, and every other
    // page of the app is the index
    const { origin: from, pathname } = new URL(event.request.url);
    if (from === origin && pathname.startsWith(scopePath) && isHostPage(pathname.slice(scopePath.length), release.release.pages)) {
      return sw.fetch(event.request);
    }
    const url = release.files.has(from + pathname) ? from + pathname : indexUrl;
    const response = await cached(url, { file: release.files.get(url)!, home: release });
    if (!response) {
      return sw.fetch(event.request);
    }
    if (event.resultingClientId) {
      state.maxSchema = Math.max(state.maxSchema, release.release.schema);
      event.waitUntil(adopt(event.resultingClientId, release));
    }
    return response;
  }

  // Precaches a release: its install files, after which it's ready, then the rest
  async function precache(release: Release): Promise<Known> {
    const name = prefix + release.id;
    installing.add(release.id);
    try {
      const cache = await sw.caches.open(name);
      const copies = copySources();
      await pool(release.files.filter((file) => file.install || file.path === INDEX_FILE), (file) => fill(cache, file, copies, true, release.fallbacks));
      // Its release.json goes in last, and marks it ready
      await cache.put(manifestUrl, new Response(JSON.stringify(release), { headers: { 'content-type': 'application/json' } }));
      return remember(release);
    } catch (error) {
      await sw.caches.delete(name);
      throw error;
    } finally {
      installing.delete(release.id);
    }
  }

  // The files the ready releases' caches may hold, by hash and extension, to copy rather than download
  function copySources(): Map<string, { url: string; cache: string }[]> {
    const sources = new Map<string, { url: string; cache: string }[]>();
    for (const { cache, files } of known.values()) {
      for (const [url, file] of files) {
        const key = `${file.sha256} ${extension(file.path)}`;
        sources.set(key, [...(sources.get(key) ?? []), { url, cache }]);
      }
    }
    return sources;
  }

  // Caches a file, copied from a ready release's cache or, unless `download` is false, downloaded:
  // an external file from its folder's fallback where `fallbacks` names one and the first fails
  async function fill(
    cache: Cache, file: ReleaseFile, copies: Map<string, { url: string; cache: string }[]>, download = true, fallbacks: Record<string, string> = {},
  ): Promise<void> {
    const url = urlOf(file);
    if (await cache.match(url)) {
      return;
    }
    for (const source of copies.get(`${file.sha256} ${extension(file.path)}`) ?? []) {
      const copy = await sw.caches.match(source.url, { cacheName: source.cache });
      if (copy) {
        await cache.put(url, copy);
        return;
      }
    }
    if (!download) {
      return;
    }
    const folder = isExternal(url) ? Object.keys(fallbacks).find((from) => url.startsWith(from)) : undefined;
    const sources = folder === undefined ? [url] : [url, fallbacks[folder] + url.slice(folder.length)];
    let failure: unknown;
    for (const source of sources) {
      try {
        // A hashed name may come from the HTTP cache, as the page's own files do on a first visit
        const response = await sw.fetch(source, { cache: file.immutable ? 'default' : 'no-cache', ...(isExternal(source) && { mode: 'cors' }) });
        if (!response.ok) {
          throw new Error(`${file.path}: HTTP ${response.status}${source === url ? '' : ` from ${source}`}`);
        }
        await cache.put(url, await verified(file, response));
        return;
      } catch (error) {
        failure ??= error;
      }
    }
    throw failure;
  }

  // Caches the rest of the current release's files, in the background, once per start unless a
  // file fails. A file that fails is left for its first fetch, or the next check. A lazy file is
  // only copied, from a ready release's cache that holds it, and otherwise waits for its first fetch.
  function fillRest(): Promise<void> {
    const release = current();
    if (!release || complete.has(release.release.id)) {
      return Promise.resolve();
    }
    if (filling?.release === release) {
      return filling.done;
    }
    const run = async (): Promise<void> => {
      const cache = await sw.caches.open(release.cache);
      const copies = copySources();
      let failed = false;
      await pool(release.release.files.filter((file) => !file.install && file.path !== INDEX_FILE), async (file) => {
        if (current() === release) {
          await fill(cache, file, copies, !file.lazy, release.release.fallbacks).catch((error: unknown) => {
            failed = true;
            warn(file.path, error);
          });
        }
      });
      if (!failed && current() === release) {
        complete.add(release.release.id);
      }
    };
    const done: Promise<void> = (filling?.done ?? Promise.resolve()).then(run).catch((error: unknown) => warn('caching the rest', error)).finally(() => {
      if (filling?.done === done) {
        filling = undefined;
      }
    });
    filling = { release, done };
    return done;
  }

  // Reads release.json and precaches the release it names, once at a time. It never rejects: a
  // release that fails leaves the running one, and is tried again at the next check.
  function check(): Promise<void> {
    checking ??= (async () => {
      await load();
      let release: Release;
      try {
        const response = await sw.fetch(manifestUrl, { cache: 'no-cache' });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        release = parseRelease(await response.json());
      } catch (error) {
        warn(RELEASE_FILE, error);
        return;
      }
      // An older release can't open a workspace a newer one upgraded
      if (release.schema < state.maxSchema) {
        warn(RELEASE_FILE, `release ${release.id} has schema ${release.schema}, below the ${state.maxSchema} already served`);
      } else {
        try {
          if (!known.has(release.id)) {
            await precache(release);
          }
          if (state.current !== release.id) {
            state.current = release.id;
            await save();
            announce(release);
          }
        } catch (error) {
          warn(`precaching release ${release.id}`, error);
        }
      }
      await cleanup().catch((error: unknown) => warn('dropping old releases', error));
    })().finally(() => {
      checking = undefined;
    });
    return checking;
  }

  // Checks, then keeps the Service Worker alive until the rest is cached
  const checkAndFill = (): Promise<void> => check().then(fillRest);

  function announce(release: Release): void {
    const channel = new BroadcastChannel(releaseChannel(scope));
    channel.postMessage({ type: 'mq-release:ready', release: releaseInfo(release) } satisfies ReleaseReady);
    channel.close();
  }

  // Drops the release caches that no live client runs, except the current one and those being
  // precached. It deletes only caches it named.
  async function cleanup(): Promise<void> {
    const live = new Set((await sw.clients.matchAll({ includeUncontrolled: true, type: 'all' })).map((client) => client.id));
    const time = now();
    let changed = false;
    for (const [id, client] of Object.entries(state.clients)) {
      if (live.has(id) && !client.listed) {
        client.listed = true;
        changed = true;
      } else if ((!live.has(id) && (client.listed || time - client.since > NEW_CLIENT_GRACE)) || !known.has(client.release)) {
        delete state.clients[id];
        changed = true;
      }
    }
    const keep = new Set([state.current, ...installing, ...Object.values(state.clients).map((client) => client.release)]);
    for (const name of await sw.caches.keys()) {
      const id = name.slice(prefix.length);
      if (name.startsWith(prefix) && !keep.has(id)) {
        known.delete(id);
        await sw.caches.delete(name);
      }
    }
    if (changed) {
      await save();
    }
  }

  sw.addEventListener('install', (event) => {
    // Its own updates take over at once: the releases switch by release.json, on reload
    event.waitUntil(sw.skipWaiting());
  });

  sw.addEventListener('activate', (event) => {
    // Activating waits only for the claim and the state: the browser holds every navigation and
    // every request of a claimed client until it ends, so the precache runs after it, kept going
    // by the events that wait on it, each navigation's and each window's ask. On a first
    // install, those requests go to the network until the release is ready, and the rest waits
    // until a window asks or a navigation: the page that registered it is still loading from the
    // network, which the rest would share
    const activated = sw.clients.claim().then(load);
    event.waitUntil(activated);
    const precaching = activated.then(() => (state.current === null ? check() : checkAndFill())).catch((error: unknown) => warn('activating', error));
    sw.background?.(precaching);
  });

  // Whether a ready release lists `url` as an external file
  const listsExternal = (url: string): boolean => [...known.values()].some((release) => release.files.has(url));

  sw.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET') {
      return;
    }
    // The host's own pages, never the app's index
    if (url.origin === origin && url.pathname.startsWith(RESERVED)) {
      return;
    }
    // Another origin's file is served only once the caches are read and a release lists it: the
    // request that starts the Service Worker goes to the network
    if (url.origin !== origin || !url.href.startsWith(scope)) {
      if (!loaded) {
        event.waitUntil(load());
        return;
      }
      if (!isExternal(url.href) || !listsExternal(url.href)) {
        return;
      }
    }
    if (request.mode === 'navigate') {
      if (!loaded || current()) {
        event.respondWith(navigate(event));
      }
      event.waitUntil(checkAndFill());
      return;
    }
    if (url.search) {
      return;
    }
    const answer = (): Promise<Response> | undefined => {
      const own = releaseOf(event.clientId);
      const seen = own && running(event.clientId);
      if (seen) {
        event.waitUntil(seen);
      }
      if (own && event.resultingClientId) {
        // A worker's script: the worker runs its window's release
        event.waitUntil(adopt(event.resultingClientId, own));
      }
      const hit = lookup(url.href, event.clientId);
      return hit && respond(request, url.href, hit, event);
    };
    if (loaded) {
      const response = answer();
      if (response) {
        event.respondWith(response);
      }
    } else {
      // Started by this request: whether a release lists it is known only once the state is read
      event.respondWith(load().then(() => answer() ?? sw.fetch(request)));
    }
  });

  sw.addEventListener('message', (event) => {
    const { data, source } = event;
    const type = typeof data === 'object' && data !== null ? (data as Partial<ReleaseRequest>).type : undefined;
    if (type !== 'mq-release:status' && type !== 'mq-release:check') {
      return;
    }
    const clientId = typeof source === 'object' && source !== null && typeof (source as { id?: unknown }).id === 'string' ? (source as { id: string }).id : '';
    event.waitUntil((async () => {
      await (type === 'mq-release:check' ? check() : load());
      const status: ReleaseStatus = { running: infoOf(state.clients[clientId]?.release), ready: infoOf(state.current ?? undefined) };
      event.ports[0]?.postMessage(status);
      // On a first install, a window may ask before the release is ready, as one whose Pyodide
      // loaded first does: the rest follows once it is
      await (current() ? fillRest() : checkAndFill());
    })());
  });
}

// The state as stored, or a fresh one where it isn't
function readState(value: unknown): State {
  const { current, maxSchema, clients } = (typeof value === 'object' && value !== null ? value : {}) as Partial<State>;
  return {
    current: typeof current === 'string' ? current : null,
    maxSchema: typeof maxSchema === 'number' ? maxSchema : 0,
    clients: typeof clients === 'object' && clients !== null ? clients : {},
  };
}

// Reads a response's body and checks it against release.json, giving a response to cache
async function verified(file: ReleaseFile, response: Response): Promise<Response> {
  const body = await response.arrayBuffer();
  if (body.byteLength !== file.size || (await sha256(body)) !== file.sha256) {
    throw new Error(`${file.path} isn't the file release.json lists`);
  }
  // The body is decoded already
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(body, { status: 200, headers });
}

async function sha256(body: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function extension(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
}

// Runs `task` on each item, CONCURRENCY at a time, and rejects with the first error once the
// tasks started have settled
async function pool<T>(items: readonly T[], task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  let failure: { error: unknown } | undefined;
  const run = async (): Promise<void> => {
    while (!failure && next < items.length) {
      const item = items[next++];
      try {
        await task(item);
      } catch (error) {
        failure ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, run));
  if (failure) {
    throw failure.error;
  }
}

function warn(what: string, error: unknown): void {
  console.warn(`[release] ${what}:`, error);
}
