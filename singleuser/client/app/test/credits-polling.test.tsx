// @vitest-environment jsdom
// The credit packs' reads of the AI credits, on fake timers, with a fake of the account service's
// credits route: one read as they open; back from a pack's checkout, a read every two seconds until
// the banked credits rise above those before it, or for thirty seconds at most, then late; a return
// with no credits before it, which the first read ends; a failed read, which stops the reads; and
// the unmount, which stops them.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { AssistantCredits } from '@microquant/api-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountConfig } from '../src/account/config.ts';
import type { Session } from '../src/account/types.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What the fake credits route answers next: the credits, or a failure it rejects with. */
const route = vi.hoisted(() => ({ answer: undefined as unknown, asked: 0, refreshed: 0 }));

vi.mock('../src/account/subscribe.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  creditsFor: async () => {
    route.asked += 1;
    if (route.answer instanceof Error) throw route.answer;
    return route.answer;
  },
}));

vi.mock('../src/account/access.ts', () => ({
  refreshAssistantCredits: async () => {
    route.refreshed += 1;
  },
}));

const { useCreditsPolling } = await import('../src/account/credits-polling.ts');
const { RETURN_POLL } = await import('../src/account/plan-polling.ts');
const { CHECKOUT_KEY, rememberCheckout } = await import('../src/account/subscribe.ts');

const BEFORE: AssistantCredits = { plan: 'plus', unlimited: false, allowance: 1000, used: 500, balance: 500, banked: 0, available: true };
const AFTER: AssistantCredits = { ...BEFORE, balance: 2500, banked: 2000 };
const CONFIG = { apiKey: 'AIzaSyA-fake-key-0123456789', projectId: 'dagboard-test', service: 'https://api.dagboard.ai' } as AccountConfig;
const SESSION: Session = { email: 'ada@example.com', verified: true, idToken: async () => 'token' };

let root: Root | undefined;
/** What the hook last returned. */
let seen: ReturnType<typeof useCreditsPolling>;

function Probe({ returning }: { returning?: { banked?: number } }) {
  seen = useCreditsPolling(CONFIG, SESSION, returning);
  return null;
}

/** Mounts the hook, back from a pack's checkout if `returning` is given, and lets its first read answer. */
async function mount(returning?: { banked?: number }) {
  root = createRoot(document.createElement('div'));
  await act(async () => root!.render(<Probe returning={returning} />));
  await advance(0);
}

function unmount() {
  act(() => root?.unmount());
  root = undefined;
}

/** Moves the fake clock on by `ms`, letting each read answer on the way. */
async function advance(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  route.answer = BEFORE;
  route.asked = 0;
  route.refreshed = 0;
  sessionStorage.clear();
});

afterEach(() => {
  unmount();
  vi.useRealTimers();
});

describe('useCreditsPolling', () => {
  it('reads the credits once as the packs open, with no return to wait for', async () => {
    rememberCheckout();
    await mount();
    expect(seen).toEqual({ credits: BEFORE, waiting: false, late: false });
    await advance(RETURN_POLL.forMs * 2);
    expect(route.asked).toBe(1);
    expect(route.refreshed).toBe(0);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).not.toBeNull();
  });

  it('back from a pack’s checkout, reads again every two seconds until the pack’s credits show', async () => {
    rememberCheckout({ kind: 'pack', banked: 0 });
    await mount({ banked: 0 });
    expect(seen).toEqual({ credits: BEFORE, waiting: true, late: false });
    await advance(RETURN_POLL.everyMs - 1);
    expect(route.asked).toBe(1);
    await advance(1);
    expect(route.asked).toBe(2);
    expect(seen.waiting).toBe(true);
    expect(route.refreshed).toBe(0);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).not.toBeNull();

    route.answer = AFTER;
    await advance(RETURN_POLL.everyMs);
    expect(route.asked).toBe(3);
    expect(seen).toEqual({ credits: AFTER, waiting: false, late: false });
    expect(route.refreshed).toBe(1);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).toBeNull();
    await advance(RETURN_POLL.forMs);
    expect(route.asked).toBe(3);
  });

  it('back from a pack’s checkout, stops after thirty seconds, late, when its credits never show', async () => {
    rememberCheckout({ kind: 'pack', banked: 0 });
    await mount({ banked: 0 });
    await advance(RETURN_POLL.forMs - 1);
    expect(seen).toMatchObject({ waiting: true, late: false });
    await advance(1);
    // A read at the start, and one every two seconds up to and including the thirtieth
    expect(route.asked).toBe(RETURN_POLL.forMs / RETURN_POLL.everyMs + 1);
    expect(seen).toEqual({ credits: BEFORE, waiting: false, late: true });
    expect(route.refreshed).toBe(1);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).toBeNull();
    await advance(RETURN_POLL.forMs);
    expect(route.asked).toBe(RETURN_POLL.forMs / RETURN_POLL.everyMs + 1);
  });

  it('back from a pack’s checkout with no credits before it, the first read ends the wait', async () => {
    rememberCheckout({ kind: 'pack' });
    await mount({});
    expect(seen).toEqual({ credits: BEFORE, waiting: false, late: false });
    expect(route.refreshed).toBe(1);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).toBeNull();
    await advance(RETURN_POLL.forMs);
    expect(route.asked).toBe(1);
  });

  it('stops at a read that fails, with no credits, and ends the wait as it does', async () => {
    route.answer = new Error('The account service is down');
    await mount();
    expect(seen).toEqual({ credits: undefined, waiting: false, late: false });
    expect(route.refreshed).toBe(0);
    unmount();

    rememberCheckout({ kind: 'pack', banked: 0 });
    route.asked = 0;
    await mount({ banked: 0 });
    expect(seen).toEqual({ credits: undefined, waiting: false, late: false });
    expect(route.refreshed).toBe(1);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).toBeNull();
    await advance(RETURN_POLL.forMs);
    expect(route.asked).toBe(1);
  });

  it('stops reading once the packs unmount', async () => {
    rememberCheckout({ kind: 'pack', banked: 0 });
    await mount({ banked: 0 });
    unmount();
    await advance(RETURN_POLL.forMs);
    expect(route.asked).toBe(1);
    expect(route.refreshed).toBe(0);
    expect(sessionStorage.getItem(CHECKOUT_KEY)).not.toBeNull();
  });
});
