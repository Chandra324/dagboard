// The seats of a browser's runtime workers: every tab of the app runs its own monoserver,
// whose pools start Pyodide workers, so twenty tabs opened together started dozens of workers,
// each hundreds of MB once it loads SciPy, and some tabs timed out or crashed. A seat is a Web
// Lock, held for as long as a worker runs, and the browser has as many as one tab's pool may run
// (defaultWorkerLimit), so its tabs share them. A pool with no worker waits for a seat; one with
// workers starts another only on a seat that's free. A pool's idle workers give up their seats
// once a pool elsewhere waits for one (WorkerPool's `seats`).

/** The part of the Web Locks API the seats use: `navigator.locks`, in a window or a worker. */
export interface Locks {
  request(name: string, options: { ifAvailable?: boolean; signal?: AbortSignal }, callback: (lock: unknown) => Promise<void> | void): Promise<unknown>;
  query(): Promise<{ pending?: { name?: string }[] }>;
}

/** A seat a worker holds until it stops. */
export interface Seat {
  release(): void;
}

/** The seats a pool takes for its workers. */
export interface WorkerSeats {
  /** A free seat, or undefined when every seat is held. */
  take(): Promise<Seat | undefined>;
  /** The first seat that's free, waiting for one, or a rejection with `signal`'s reason. */
  wait(signal: AbortSignal): Promise<Seat>;
  /** Whether a pool waits for a seat. */
  wanted(): Promise<boolean>;
}

/** The prefix of the seats' locks' names, which a seat's number follows. */
export const SEAT_LOCK = 'mq-runtime-worker-seat-';

// Holds the lock `name` until the seat is released, or gives undefined where the request gives no lock
function hold(locks: Locks, name: string, options: { ifAvailable?: boolean; signal?: AbortSignal }): Promise<Seat | undefined> {
  return new Promise<Seat | undefined>((resolve, reject) => {
    locks.request(name, options, (lock) => {
      if (lock === null) {
        resolve(undefined);
        return;
      }
      return new Promise<void>((released) => resolve({ release: () => released() }));
    }).catch(reject);
  });
}

/** `count` seats on `locks`, shared by the pools of every tab of the origin that use the same count. */
export function lockSeats(locks: Locks, count: number): WorkerSeats {
  const names = Array.from({ length: Math.max(1, count) }, (_, i) => `${SEAT_LOCK}${i}`);
  return {
    take: async () => {
      for (const name of names) {
        const seat = await hold(locks, name, { ifAvailable: true });
        if (seat !== undefined) {
          return seat;
        }
      }
      return undefined;
    },
    wait: (signal) => {
      // Asks for every seat, takes the first, and lets go of the requests and of any other seat granted meanwhile
      const others = new AbortController();
      const asked = AbortSignal.any([signal, others.signal]);
      let taken = false;
      return new Promise<Seat>((resolve, reject) => {
        let refused = 0;
        for (const name of names) {
          hold(locks, name, { signal: asked }).then((seat) => {
            if (seat === undefined) {
              return;
            }
            if (taken || signal.aborted) {
              seat.release();
              return;
            }
            taken = true;
            others.abort();
            resolve(seat);
          }, () => {
            // An aborted request rejects; once all have, unless one was taken, the wait was cancelled
            if (++refused === names.length && !taken) {
              reject(signal.reason);
            }
          });
        }
      });
    },
    wanted: async () => {
      const { pending = [] } = await locks.query();
      return pending.some(({ name }) => name?.startsWith(SEAT_LOCK));
    },
  };
}

/** The seats of `navigator.locks`, where the scope has it, for `count` workers; else none, and pools run as many as their limits allow. */
export function browserSeats(count: number, scope: { navigator?: { locks?: unknown } } = globalThis): WorkerSeats | undefined {
  const locks = scope.navigator?.locks as Locks | undefined;
  return locks === undefined ? undefined : lockSeats(locks, count);
}
