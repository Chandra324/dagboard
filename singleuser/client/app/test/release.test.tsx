// @vitest-environment jsdom
// The release build's start-up in the window, against a fake Service Worker: sw.js
// registered at the base once the page has loaded, a notice once for each newer release, by what
// the Service Worker says at start, announces and finds every 30 minutes while the tab is
// visible, the ask on a first visit that has it cache the rest, and the notice itself, with
// its Reload button.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { Notifications, notifications } from '@mantine/notifications';
import { releaseChannel, type ReleaseInfo, type ReleaseRequest, type ReleaseStatus } from '@microquant/release';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_EVERY, showReleaseNotice, startRelease, type ReleaseContainer, type ReleaseNotice } from '../src/release.tsx';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A: ReleaseInfo = { id: 'a'.repeat(64), build: '0.1.0+aaaaaaaaaaaa', schema: 2 };
const B: ReleaseInfo = { id: 'b'.repeat(64), build: '0.1.0+bbbbbbbbbbbb', schema: 2 };
const C: ReleaseInfo = { id: 'c'.repeat(64), build: '0.2.0+cccccccccccc', schema: 3 };
const SCOPE = new URL('/', location.href).href;

// A Service Worker that answers each ask with `status`, and records the asks and registrations.
// It controls the tab, unless it's a first visit's.
function fakeContainer(status: ReleaseStatus, { firstVisit = false } = {}) {
  const asked: ReleaseRequest['type'][] = [];
  const active = {
    postMessage: (message: ReleaseRequest, [port]: Transferable[]) => {
      asked.push(message.type);
      (port as MessagePort).postMessage(container.status);
    },
  };
  const container = {
    status,
    asked,
    register: vi.fn(async () => ({})),
    controller: firstVisit ? null : active,
    ready: Promise.resolve({ active }),
  } satisfies ReleaseContainer & Record<string, unknown>;
  return container;
}

const settle = () => new Promise((done) => setTimeout(done, 20));

function announce(release: ReleaseInfo) {
  const channel = new BroadcastChannel(releaseChannel(SCOPE));
  channel.postMessage({ type: 'mq-release:ready', release });
  channel.close();
}

const stops: (() => void)[] = [];
let notices: ReleaseNotice[];
const start = (container: ReleaseContainer, running = { build: A.build, schema: A.schema }, settled?: Promise<unknown>) => {
  stops.push(startRelease({ running, base: '/', container, notify: (notice) => notices.push(notice), settled }));
};

beforeEach(() => {
  notices = [];
});

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('startRelease', () => {
  it("registers sw.js at the base once the page has loaded, and says nothing while this tab's release is the newest", async () => {
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    const container = fakeContainer({ running: A, ready: A });
    start(container);
    expect(container.register).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('load'));
    expect(container.register).toHaveBeenCalledWith('/sw.js', { scope: '/', updateViaCache: 'none' });
    await settle();
    expect(container.asked).toEqual(['mq-release:status']);
    expect(notices).toEqual([]);
  });

  it('shows a notice when a newer release is ready at start, and when one is announced, once each', async () => {
    start(fakeContainer({ running: A, ready: B }));
    await settle();
    expect(notices).toEqual([{ release: B, upgrade: false }]);

    announce(B);
    announce(A);
    announce(C);
    await settle();
    expect(notices).toEqual([{ release: B, upgrade: false }, { release: C, upgrade: true }]);
  });

  it("goes by this tab's build when the network served it, as on a first visit", async () => {
    start(fakeContainer({ running: null, ready: A }));
    await settle();
    announce(A);
    await settle();
    expect(notices).toEqual([]);
    announce(C);
    await settle();
    expect(notices).toEqual([{ release: C, upgrade: true }]);
  });

  it('asks the Service Worker to check every 30 minutes while the tab is visible', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const container = fakeContainer({ running: A, ready: A });
    start(container);
    vi.advanceTimersByTime(CHECK_EVERY);
    visibility.mockReturnValue('visible');
    container.status = { running: A, ready: B };
    vi.advanceTimersByTime(CHECK_EVERY);
    await settle();
    expect(container.asked).toEqual(['mq-release:status', 'mq-release:check']);
    expect(notices).toEqual([{ release: B, upgrade: false }]);
  });

  it('on a first visit, asks the active Service Worker once, when the tab has settled, so that it caches the rest', async () => {
    const container = fakeContainer({ running: null, ready: A }, { firstVisit: true });
    let settled = () => {};
    start(container, undefined, new Promise<void>((resolve) => {
      settled = resolve;
    }));
    await settle();
    expect(container.asked).toEqual([]);
    settled();
    await settle();
    expect(container.asked).toEqual(['mq-release:status']);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(container.asked).toEqual(['mq-release:status']);
  });

  it('on a first visit, asks when the tab is hidden before it has settled', async () => {
    const container = fakeContainer({ running: null, ready: A }, { firstVisit: true });
    start(container, undefined, new Promise(() => {}));
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(container.asked).toEqual(['mq-release:status']);
  });

  it('asks only at start when the Service Worker controls the tab, since that has it cache the rest', async () => {
    const container = fakeContainer({ running: A, ready: A });
    start(container, undefined, Promise.resolve());
    await settle();
    expect(container.asked).toEqual(['mq-release:status']);
  });

  it('does nothing where there are no Service Workers', () => {
    expect(navigator.serviceWorker).toBeUndefined();
    expect(() => startRelease({ running: A, base: '/' })()).not.toThrow();
  });
});

describe('showReleaseNotice', () => {
  it('says to reload, or to reload to keep saving for a higher schema, and Reload reloads', async () => {
    // Mantine reads the color scheme
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener: () => {}, removeEventListener: () => {} }));
    const element = document.createElement('div');
    document.body.append(element);
    const root = createRoot(element);
    await act(async () => {
      root.render(<MantineProvider><Notifications /></MantineProvider>);
    });
    const reload = vi.fn();
    const shown = () => document.body.textContent ?? '';

    await act(() => showReleaseNotice({ release: B, upgrade: false }, reload));
    expect(shown()).toContain('A new release of dagboard.ai is ready');
    expect(shown()).toContain('Reload to switch this tab to it. Other tabs keep theirs until they reload.');

    await act(() => showReleaseNotice({ release: C, upgrade: true }, reload));
    expect(shown()).toContain('It upgrades your workspace, so this tab stops saving once another tab runs it. Reload to keep saving.');
    expect(shown()).not.toContain('Other tabs keep theirs');
    const buttons = [...document.querySelectorAll('button')].filter((button) => button.textContent === 'Reload');
    expect(buttons).toHaveLength(1);
    await act(async () => buttons[0]!.click());
    expect(reload).toHaveBeenCalledOnce();

    act(() => notifications.clean());
    act(() => root.unmount());
    element.remove();
  });
});
