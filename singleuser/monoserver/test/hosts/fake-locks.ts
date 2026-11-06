// A fake of the Web Locks API's exclusive locks, as the seats use them: Node has no
// navigator.locks. Requests for a name are granted in turn; one with ifAvailable gets null when the
// name is held or asked for, and one whose signal aborts leaves the queue and rejects.
import type { Locks } from '../../src/hosts/seats.ts';

interface Request {
  name: string;
  grant: () => void;
}

export class FakeLocks implements Locks {
  private readonly held = new Set<string>();
  private readonly queue: Request[] = [];

  request(name: string, options: { ifAvailable?: boolean; signal?: AbortSignal }, callback: (lock: unknown) => Promise<void> | void): Promise<unknown> {
    const { ifAvailable = false, signal } = options;
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    const free = !this.held.has(name) && !this.queue.some((request) => request.name === name);
    if (ifAvailable && !free) {
      return Promise.resolve(callback(null));
    }
    const run = async (): Promise<unknown> => {
      this.held.add(name);
      try {
        return await callback({ name });
      } finally {
        this.held.delete(name);
        this.next(name);
      }
    };
    if (free) {
      return run();
    }
    return new Promise((resolve, reject) => {
      const request: Request = { name, grant: () => void run().then(resolve, reject) };
      this.queue.push(request);
      signal?.addEventListener('abort', () => {
        const i = this.queue.indexOf(request);
        if (i >= 0) {
          this.queue.splice(i, 1);
          reject(signal.reason);
        }
      }, { once: true });
    });
  }

  query(): Promise<{ pending: { name: string }[]; held: { name: string }[] }> {
    return Promise.resolve({ pending: this.queue.map(({ name }) => ({ name })), held: [...this.held].map((name) => ({ name })) });
  }

  /** The names held now, sorted. */
  holding(): string[] {
    return [...this.held].sort();
  }

  private next(name: string): void {
    const i = this.queue.findIndex((request) => request.name === name);
    if (i >= 0) {
      const [request] = this.queue.splice(i, 1);
      request!.grant();
    }
  }
}
