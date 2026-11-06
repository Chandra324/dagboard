// An in-memory Cache API for the Service Worker's tests: entries keyed by URL, as the browser's are
// for responses without Vary, and a quota in bytes across every cache, past which put() fails as
// the browser's does.

interface Entry {
  body: Uint8Array;
  status: number;
  headers: [string, string][];
}

function keyOf(request: RequestInfo | URL, options?: CacheQueryOptions): string {
  const url = new URL(typeof request === 'string' || request instanceof URL ? request : request.url);
  url.hash = '';
  if (options?.ignoreSearch) {
    url.search = '';
  }
  return url.href;
}

function responseOf({ body, status, headers }: Entry): Response {
  return new Response(body.slice(), { status, headers });
}

class MemoryCache implements Cache {
  readonly entries = new Map<string, Entry>();
  private readonly storage: MemoryCacheStorage;

  constructor(storage: MemoryCacheStorage) {
    this.storage = storage;
  }

  async match(request: RequestInfo | URL, options?: CacheQueryOptions): Promise<Response | undefined> {
    const key = keyOf(request, options);
    const entry = options?.ignoreSearch ? [...this.entries].find(([url]) => keyOf(url, options) === key)?.[1] : this.entries.get(key);
    return entry && responseOf(entry);
  }

  async matchAll(request?: RequestInfo | URL, options?: CacheQueryOptions): Promise<readonly Response[]> {
    return [...this.entries].filter(([url]) => request === undefined || keyOf(url, options) === keyOf(request, options)).map(([, entry]) => responseOf(entry));
  }

  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    const key = keyOf(request);
    const body = new Uint8Array(await response.arrayBuffer());
    this.storage.reserve(body.length - (this.entries.get(key)?.body.length ?? 0));
    const headers: [string, string][] = [];
    response.headers.forEach((value, name) => headers.push([name, value]));
    this.entries.set(key, { body, status: response.status, headers });
  }

  async delete(request: RequestInfo | URL, options?: CacheQueryOptions): Promise<boolean> {
    const key = keyOf(request, options);
    const entry = this.entries.get(key);
    if (entry) {
      this.storage.reserve(-entry.body.length);
    }
    return this.entries.delete(key);
  }

  async keys(): Promise<readonly Request[]> {
    return [...this.entries.keys()].map((url) => new Request(url));
  }

  add(): Promise<void> {
    throw new Error('not faked');
  }

  addAll(): Promise<void> {
    throw new Error('not faked');
  }

  /** The URLs it holds. */
  urls(): string[] {
    return [...this.entries.keys()];
  }

  bytes(): number {
    return [...this.entries.values()].reduce((total, entry) => total + entry.body.length, 0);
  }
}

export class MemoryCacheStorage implements CacheStorage {
  readonly caches = new Map<string, MemoryCache>();
  /** The bytes every cache may hold together. */
  quota = Infinity;
  /** The bytes they hold. */
  used = 0;

  async open(name: string): Promise<MemoryCache> {
    let cache = this.caches.get(name);
    if (!cache) {
      cache = new MemoryCache(this);
      this.caches.set(name, cache);
    }
    return cache;
  }

  async has(name: string): Promise<boolean> {
    return this.caches.has(name);
  }

  async delete(name: string): Promise<boolean> {
    const cache = this.caches.get(name);
    if (cache) {
      this.used -= cache.bytes();
    }
    return this.caches.delete(name);
  }

  async keys(): Promise<string[]> {
    return [...this.caches.keys()];
  }

  async match(request: RequestInfo | URL, options?: MultiCacheQueryOptions): Promise<Response | undefined> {
    if (options?.cacheName !== undefined) {
      return this.caches.get(options.cacheName)?.match(request, options);
    }
    for (const cache of this.caches.values()) {
      const response = await cache.match(request, options);
      if (response) {
        return response;
      }
    }
    return undefined;
  }

  reserve(bytes: number): void {
    if (bytes > 0 && this.used + bytes > this.quota) {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    }
    this.used += bytes;
  }
}
