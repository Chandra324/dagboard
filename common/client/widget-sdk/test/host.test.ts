// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFrameHost, type FrameHostOptions } from '../src/host.ts';
import { type FrameProps, LOAD, PROTOCOL_VERSION } from '../src/protocol.ts';
import { LIGHT_THEME } from '../src/theme.ts';
import { wire } from '../src/values.ts';

const PROPS: FrameProps = { label: 'Symbol', disabled: false, required: true, settings: { CSS: '' }, inputs: {}, outputs: { '': wire.str('AAPL') } };

/** A host in a new container, and the frame's side: what it was posted, and its port once loaded. */
function framed(options: Partial<FrameHostOptions> = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const events = { onUpdate: vi.fn(), onHeight: vi.fn(), onStop: vi.fn() };
  const host = createFrameHost(container, { src: '/widget-frame.html', title: 'Symbol', script: 'widget()', stylesheet: 'p{}', ...events, ...options });
  // As the host calls it: the message, the target origin and the port
  const posted = vi.fn<(message: unknown, targetOrigin: string, transfer: Transferable[]) => void>();
  host.iframe.contentWindow!.postMessage = posted as unknown as Window['postMessage'];
  const received: unknown[] = [];
  let port: MessagePort | undefined;
  /** The frame's document loads, as the browser fires its load event. */
  const load = () => {
    host.iframe.dispatchEvent(new Event('load'));
    const call = posted.mock.calls.at(-1);
    port = (call?.[2] as MessagePort[] | undefined)?.[0];
    if (port) {
      port.onmessage = (event) => received.push(event.data);
    }
    return call;
  };
  const post = (message: unknown) => port!.postMessage(message);
  return { container, host, events, posted, received, load, post, port: () => port };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("the host of a widget's frame", () => {
  let hosts: ReturnType<typeof framed>[] = [];
  const make = (options?: Partial<FrameHostOptions>) => {
    const made = framed(options);
    hosts.push(made);
    return made;
  };
  beforeEach(() => {
    hosts = [];
  });
  afterEach(() => {
    hosts.forEach(({ host }) => host.dispose());
    document.body.replaceChildren();
  });

  it('adds a sandboxed frame of the frame document, with no referrer', () => {
    const { container, host } = make();
    expect([...container.children]).toEqual([host.iframe]);
    expect(host.iframe.getAttribute('sandbox')).toBe('allow-scripts');
    expect(host.iframe.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(host.iframe.getAttribute('src')).toBe('/widget-frame.html');
    expect(host.iframe.title).toBe('Symbol');
  });

  it("posts the package and a port once the frame's document has loaded, and nothing before", () => {
    const { load, posted } = make();
    expect(posted).not.toHaveBeenCalled();
    const [message, target, transfer] = load()!;
    expect(message).toEqual({ type: LOAD, protocol: PROTOCOL_VERSION, script: 'widget()', stylesheet: 'p{}' });
    expect(target).toBe('*');
    expect(transfer).toHaveLength(1);
  });

  it('gives a ready widget the latest theme, size and props, in that order, then each change', async () => {
    const { host, load, post, received } = make();
    host.setProps({ ...PROPS, label: 'Old' });
    host.setProps(PROPS);
    host.setTheme(LIGHT_THEME);
    load();
    host.setSize({ width: 100, height: 36 });
    await tick();
    expect(received).toEqual([]);
    post({ type: 'ready', protocol: PROTOCOL_VERSION });
    await tick();
    expect(received).toEqual([
      { type: 'theme', theme: LIGHT_THEME },
      { type: 'size', size: { width: 100, height: 36 } },
      { type: 'props', props: PROPS },
    ]);
    host.setProps({ ...PROPS, disabled: true });
    await tick();
    expect(received.at(-1)).toEqual({ type: 'props', props: { ...PROPS, disabled: true } });
  });

  it("takes a ready widget's updates and heights, and ignores what isn't a widget's message", async () => {
    const { events, load, post } = make();
    load();
    post({ type: 'update', outputs: { '': wire.str('early') } });
    post({ type: 'ready', protocol: PROTOCOL_VERSION });
    post({ type: 'update', outputs: { '': wire.str('MSFT') } });
    post({ type: 'update', outputs: { '': 'MSFT' } });
    post({ type: 'props', props: PROPS });
    post({ type: 'height', height: 62 });
    await tick();
    expect(events.onUpdate.mock.calls).toEqual([[{ '': wire.str('MSFT') }]]);
    expect(events.onHeight.mock.calls).toEqual([[62]]);
    expect(events.onStop).not.toHaveBeenCalled();
  });

  it('stops a widget that fails, and removes its frame', async () => {
    const { container, events, load, post } = make();
    load();
    post({ type: 'error', message: "The widget's script didn't load" });
    await tick();
    expect(events.onStop.mock.calls).toEqual([["The widget's script didn't load", { kind: 'script-not-loaded' }]]);
    expect(container.children).toHaveLength(0);
  });

  it("tells a widget's own message from the frame's failures, and keeps it as the widget wrote it", async () => {
    for (const [message, why] of [
      ['Rates must be a table', { kind: 'failed', message: 'Rates must be a table' }],
      ['', { kind: 'failed', message: '' }],
      ["The widget's script failed", { kind: 'script-failed' }],
      ["The widget's code failed", { kind: 'code-failed' }],
    ] as const) {
      const { events, load, post } = make();
      load();
      post({ type: 'error', message });
      await tick();
      expect(events.onStop.mock.calls).toEqual([[message || 'The widget failed', why]]);
    }
  });

  it('stops a widget whose frame loads another document, which could be anyone', async () => {
    const { container, events, load, post, posted } = make();
    load();
    post({ type: 'ready', protocol: PROTOCOL_VERSION });
    await tick();
    load();
    expect(posted).toHaveBeenCalledTimes(1);
    expect(events.onStop.mock.calls).toEqual([['The widget left its frame, so it was stopped', { kind: 'left-frame' }]]);
    expect(container.children).toHaveLength(0);
  });

  it("stops a widget that isn't ready in time, or speaks another version", async () => {
    vi.useFakeTimers();
    try {
      const late = make({ readyTimeoutMs: 1_000 });
      late.load();
      vi.advanceTimersByTime(1_000);
      expect(late.events.onStop.mock.calls).toEqual([["The widget didn't start", { kind: 'not-started' }]]);
    } finally {
      vi.useRealTimers();
    }
    const other = make();
    other.load();
    other.post({ type: 'ready', protocol: 2 });
    await tick();
    expect(other.events.onStop.mock.calls).toEqual([[`The widget speaks version 2 of the frame's messages, and this app ${PROTOCOL_VERSION}`, { kind: 'version', version: 2 }]]);
  });

  it('closes the port when it is disposed, and posts nothing after', async () => {
    const { host, load, post, received, events } = make();
    load();
    post({ type: 'ready', protocol: PROTOCOL_VERSION });
    await tick();
    host.dispose();
    host.setProps(PROPS);
    post({ type: 'update', outputs: {} });
    await tick();
    expect(received).toEqual([]);
    expect(events.onUpdate).not.toHaveBeenCalled();
    expect(host.iframe.isConnected).toBe(false);
  });
});
