// The subscriber's dagboard.ai account as a place to keep the workspace, from the window:
// no token, and so no Firebase, until the workspace is kept in the account or the user chooses it;
// the ID token given to the monoserver then, and renewed five minutes before it expires; the
// sign-in from a click, which is the account's; sign-out, here or anywhere the app signs out; and
// the storage port's drive methods over it. A fake stands for the app's sign-in, and the contracts'
// fake gateway for the monoserver.

import { FakeGateway } from '@microquant/api-core/contract';
import { serve, type Endpoint } from '@microquant/contracts/rpc';
import {
  STORAGE_DRIVE_FOLDERS, STORAGE_DRIVE_TOKEN, STORAGE_STATUS, STORAGE_SYNC, STORAGE_USE_DRIVE, type FolderStorageStatus, type StorageStatus,
} from '@microquant/contracts/storage';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkerBackend, expiry, RENEW_BEFORE_MS, RENEW_RETRY_MS, WindowAccountDrive, type AccountSignIn, type Timers } from '../src/index.ts';

const HOUR = 60 * 60_000;

/** Timers that run as a test moves the clock. */
class ManualTimers implements Timers {
  now = Date.parse('2026-10-24T12:00:00Z');
  private next = 0;
  private readonly pending = new Map<number, { at: number; run: () => void }>();

  setTimeout(run: () => void, ms: number): unknown {
    this.pending.set(++this.next, { at: this.now + ms, run });
    return this.next;
  }

  clearTimeout(timer: unknown): void {
    this.pending.delete(timer as number);
  }

  get scheduled(): number[] {
    return [...this.pending.values()].map(({ at }) => at - this.now);
  }

  async advance(ms: number): Promise<void> {
    this.now += ms;
    for (const [id, { at, run }] of [...this.pending].sort(([, a], [, b]) => a.at - b.at)) {
      if (at <= this.now && this.pending.delete(id)) {
        run();
      }
    }
    await settled();
  }
}

const settled = () => new Promise((done) => setTimeout(done, 0));

const base64url = (text: string) => btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
/** An ID token, as Firebase's, that expires at `expires`, in ms. */
const idToken = (n: number, expires: number) => `${base64url('{"alg":"RS256"}')}.${base64url(JSON.stringify({ n, exp: expires / 1000 }))}.sig`;

/** The app's sign-in: a session in Firebase, which the browser remembers, and its tokens. */
class FakeAccount implements AccountSignIn {
  /** Whether Firebase has a session. */
  session = false;
  /** Whether the browser remembers one. */
  remembered = false;
  /** Why the next token fails, as where Firebase can't be reached. */
  fail?: Error;
  /** Each token, by its number, as Firebase issued it. */
  readonly issued: string[] = [];
  /** How many times the user was sent where they sign in. */
  sentToSignIn = 0;
  private current?: string;
  private readonly listeners = new Set<() => void>();
  private readonly clock: () => number;

  constructor(clock: () => number) {
    this.clock = clock;
  }

  signedIn = () => this.remembered;
  signIn = vi.fn(async () => {
    if (this.session) {
      this.remember(true);
      return true;
    }
    this.sentToSignIn++;
    return false;
  });
  signOut = vi.fn(async () => {
    this.session = false;
    this.remember(false);
  });
  token = vi.fn(async (force?: boolean) => {
    if (this.fail) {
      throw this.fail;
    }
    if (!this.session) {
      return undefined;
    }
    if (force || this.current === undefined) {
      this.current = idToken(this.issued.length + 1, this.clock() + HOUR);
      this.issued.push(this.current);
    }
    return this.current;
  });

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Signs in, as Settings → Account does. */
  signInElsewhere(): void {
    this.session = true;
    this.remember(true);
  }

  remember(remembered: boolean): void {
    this.remembered = remembered;
    this.listeners.forEach((listener) => listener());
  }
}

const opened: { close(): void }[] = [];
afterEach(() => {
  opened.splice(0).forEach((drive) => drive.close());
});

function setUp({ signedIn = false, kept = false }: { signedIn?: boolean; kept?: boolean } = {}) {
  const timers = new ManualTimers();
  const account = new FakeAccount(() => timers.now);
  account.session = signedIn;
  account.remembered = signedIn;
  const given: (string | undefined)[] = [];
  const isKept = vi.fn(async () => kept);
  const drive = new WindowAccountDrive({ signIn: account, give: async (token) => void given.push(token), kept: isKept, now: () => timers.now, timers });
  opened.push(drive);
  return { drive, account, given, isKept, timers };
}

describe("the window's account drive", () => {
  it('gets no token where the browser remembers no session, or the workspace is kept elsewhere', async () => {
    const none = setUp();
    await none.drive.ready;
    expect([none.isKept.mock.calls.length, none.account.token.mock.calls.length, none.given]).toEqual([0, 0, []]);

    const elsewhere = setUp({ signedIn: true });
    await elsewhere.drive.ready;
    expect([elsewhere.isKept.mock.calls.length, elsewhere.account.token.mock.calls.length, elsewhere.given]).toEqual([1, 0, []]);
    // Signing in elsewhere gets none either, until the account is used
    elsewhere.account.remember(true);
    await settled();
    expect(elsewhere.account.token).not.toHaveBeenCalled();
  });

  it('gives the token as the window starts where the workspace is kept in the account, and renews it five minutes before it expires', async () => {
    const { drive, account, given, timers } = setUp({ signedIn: true, kept: true });
    await drive.ready;
    expect(given).toEqual([account.issued[0]]);
    expect(timers.scheduled).toEqual([HOUR - RENEW_BEFORE_MS]);

    await timers.advance(HOUR - RENEW_BEFORE_MS);

    expect(account.token).toHaveBeenLastCalledWith(true);
    expect(given).toEqual(account.issued);
    expect(account.issued).toHaveLength(2);
    expect(timers.scheduled).toEqual([HOUR - RENEW_BEFORE_MS]);
  });

  it('signs in from a click once the subscriber has a session, and takes them where they sign in without one', async () => {
    const { drive, account, given } = setUp();

    await expect(drive.signIn()).resolves.toBe(false);
    expect([account.sentToSignIn, given]).toEqual([1, []]);

    account.signInElsewhere();
    await settled();
    expect(given).toEqual([]);
    await expect(drive.signIn()).resolves.toBe(true);
    expect(account.token).toHaveBeenLastCalledWith(true);
    expect(given).toEqual([account.issued[0]]);
  });

  it('forgets the token once the subscriber signs out, here or in Settings, and gives one once they sign in again', async () => {
    const { drive, account, given, timers } = setUp({ signedIn: true, kept: true });
    await drive.ready;

    await drive.signOut();
    expect(account.signOut).toHaveBeenCalled();
    expect(given.at(-1)).toBeUndefined();
    expect(timers.scheduled).toEqual([]);

    account.signInElsewhere();
    await settled();
    expect(given.at(-1)).toBe(account.issued.at(-1));

    // Settings' Sign out
    account.session = false;
    account.remember(false);
    await settled();
    expect(given.at(-1)).toBeUndefined();
    expect(drive.signedIn()).toBe(false);
  });

  it("keeps the monoserver's token and tries again later where Firebase can't be reached", async () => {
    const { drive, account, given, timers } = setUp({ signedIn: true, kept: true });
    await drive.ready;
    account.fail = new Error('auth/network-request-failed');
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await timers.advance(HOUR - RENEW_BEFORE_MS);

    expect(given).toEqual([account.issued[0]]);
    expect(timers.scheduled).toEqual([RENEW_RETRY_MS]);
    account.fail = undefined;
    await timers.advance(RENEW_RETRY_MS);
    expect(given).toEqual(account.issued);
    expect(account.issued).toHaveLength(2);
  });

  it("reads a token's expiry, or takes an hour where it can't", () => {
    const now = Date.parse('2026-10-24T12:00:00Z');
    expect(expiry(idToken(1, now + 1234_000), now)).toBe(now + 1234_000);
    expect(expiry('not-a-jwt', now)).toBe(now + HOUR);
  });
});

describe("the backend's storage port, with the account", () => {
  // Two ends that deliver each other's messages as they are, a task later, as a MessagePort would
  function pair(): [Endpoint, Endpoint] {
    const targets = [new EventTarget(), new EventTarget()];
    const end = (own: EventTarget, other: EventTarget): Endpoint => ({
      postMessage: (data) => setTimeout(() => other.dispatchEvent(Object.assign(new Event('message'), { data }))),
      addEventListener: (type, listener) => own.addEventListener(type, listener),
      removeEventListener: (type, listener) => own.removeEventListener(type, listener),
    });
    return [end(targets[0], targets[1]), end(targets[1], targets[0])];
  }

  it('offers the account where the app does, and keeps the workspace in a folder there, with the token, signing in again to allow it', async () => {
    const account = new FakeAccount(Date.now);
    account.session = true;
    account.remembered = true;
    // Set in the gateway's handler, where the checker doesn't follow it
    let status = { location: 'browser' } as StorageStatus;
    const tokens: unknown[] = [];
    const calls: unknown[] = [];
    const gateway = new FakeGateway()
      .answer(STORAGE_STATUS, () => status)
      .answer(STORAGE_DRIVE_TOKEN, ({ body }) => {
        tokens.push(body);
        return {};
      })
      .answer(STORAGE_DRIVE_FOLDERS, ({ body }) => {
        calls.push(['folders', tokens.length]);
        return { folders: [{ drive: (body as { drive: string }).drive, id: 'item-1', name: 'reports' }] };
      })
      .answer(STORAGE_USE_DRIVE, ({ body }) => {
        calls.push(body);
        status = { location: 'folder', folder: 'reports', drive: 'dagboard', access: 'granted', conflicts: 0, skipped: 0 };
        return status;
      })
      .answer(STORAGE_SYNC, () => {
        calls.push('sync');
        return status;
      });
    const [window, monoserver] = pair();
    const stop = serve(monoserver, gateway);
    const plain = createWorkerBackend(pair()[0], { storageManager: null, folderPicker: null, page: null });
    const backend = createWorkerBackend(window, { storageManager: null, folderPicker: null, page: null, accountDrive: account });
    const { storage } = backend;
    try {
      expect(plain.storage.drives).toBeUndefined();
      expect(storage.drives).toEqual([{ id: 'dagboard', name: 'your dagboard.ai account' }]);
      expect(storage.driveSignedIn!('dagboard')).toBe(true);
      await vi.waitFor(() => expect(gateway.calls.map(({ method }) => method)).toContain(STORAGE_STATUS));
      expect(tokens).toEqual([]);

      // The folders wait for the token
      await expect(storage.driveFolders!('dagboard')).resolves.toEqual([{ id: 'item-1', name: 'reports' }]);
      expect(calls).toEqual([['folders', 1]]);
      expect(tokens).toEqual([{ drive: 'dagboard', token: account.issued[0] }]);
      await expect(storage.useDriveFolder!('dagboard', { id: 'item-1' })).resolves.toMatchObject({
        location: 'folder', folder: { name: 'reports', drive: { id: 'dagboard', name: 'your dagboard.ai account' }, access: 'granted' },
      });

      // The service refused the token
      status = { ...(status as FolderStorageStatus), access: 'prompt' };
      await storage.status();
      status = { ...(status as FolderStorageStatus), access: 'granted' };
      await expect(storage.allowFolder!()).resolves.toMatchObject({ folder: { access: 'granted' } });
      expect(account.signIn).toHaveBeenCalledOnce();
      expect(calls.at(-1)).toBe('sync');
      expect(tokens.at(-1)).toEqual({ drive: 'dagboard', token: account.issued.at(-1) });
      expect(account.issued).toHaveLength(2);

      await storage.signOutDrive!('dagboard');
      expect(tokens.at(-1)).toEqual({ drive: 'dagboard' });
      expect(storage.driveSignedIn!('dagboard')).toBe(false);
    } finally {
      plain.close();
      backend.close();
      stop();
    }
  });

  it('gives the token as the window starts where the workspace is kept in the account', async () => {
    const account = new FakeAccount(Date.now);
    account.session = true;
    account.remembered = true;
    const tokens: unknown[] = [];
    const gateway = new FakeGateway()
      .answer(STORAGE_STATUS, () => ({ location: 'folder', folder: 'reports', drive: 'dagboard', access: 'prompt', conflicts: 0, skipped: 0 }))
      .answer(STORAGE_DRIVE_TOKEN, ({ body }) => {
        tokens.push(body);
        return {};
      });
    const [window, monoserver] = pair();
    const stop = serve(monoserver, gateway);
    const backend = createWorkerBackend(window, { storageManager: null, folderPicker: null, page: null, accountDrive: account });
    try {
      await vi.waitFor(() => expect(tokens).toEqual([{ drive: 'dagboard', token: account.issued[0] }]));
    } finally {
      backend.close();
      stop();
    }
  });
});
