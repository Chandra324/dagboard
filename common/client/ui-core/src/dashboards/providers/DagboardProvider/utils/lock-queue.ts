/**
 * A first-in, first-out lock: each `acquire` resolves once the holders before it have released
 * it.
 */
class LockQueue {
  private queue: (() => void)[] = [];
  private isLocked = false;
  private freed: (() => void)[] = [];

  async acquire(): Promise<void> {
    return new Promise<void>((resolve) => {
      const tryAcquire = () => {
        if (!this.isLocked) {
          this.isLocked = true;
          resolve();
        } else {
          this.queue.push(tryAcquire);
        }
      };
      tryAcquire();
    });
  }

  release(): void {
    this.isLocked = false;
    const next = this.queue.shift();
    if (next) {
      next();
      return;
    }
    const freed = this.freed;
    this.freed = [];
    freed.forEach((resolve) => resolve());
  }

  /** Resolves once nothing holds the lock or waits for it, which may be at once */
  whenFree(): Promise<void> {
    if (!this.busy()) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => this.freed.push(resolve));
  }

  /** Whether something holds the lock or waits for it */
  busy(): boolean {
    return this.isLocked || this.queue.length > 0;
  }
}

/**
 * The one lock that the app's dagboards share, so that their computes and reads run one at a
 * time.
 */
export const globalLock = new LockQueue();

/** Runs `callback` once it holds the global lock, and releases the lock when it ends, however it ends. */
export function lockOnFn(callback: () => Promise<void> | void): Promise<void> {
  return new Promise((resolve) => {
    globalLock.acquire().then(resolve);
  })
    .then(async () => {
      await callback();
    })
    .finally(() => {
      globalLock.release();
    });
}
