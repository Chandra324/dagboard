// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connect } from '../src/connect.ts';
import { type FrameProps, PORT_GLOBAL, PROTOCOL_VERSION } from '../src/protocol.ts';
import { DARK_THEME } from '../src/theme.ts';
import { wire } from '../src/values.ts';

const PROPS: FrameProps = { label: 'Symbol', disabled: false, required: false, settings: { CSS: 'input { color: red; }' }, inputs: {}, outputs: { '': wire.str('AAPL') } };

// Only to check that nothing happens in that time: what a case expects to arrive, it waits for with vi.waitFor
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

/** A frame's window with the port the bootstrap leaves, and the host's end of it. */
function frame() {
  const channel = new MessageChannel();
  Object.defineProperty(globalThis, PORT_GLOBAL, { value: channel.port2, configurable: true });
  const received: unknown[] = [];
  channel.port1.onmessage = (event) => received.push(event.data);
  return { host: channel.port1, received };
}

describe("a widget's connect()", () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>)[PORT_GLOBAL];
    document.head.replaceChildren();
    document.documentElement.removeAttribute('style');
  });

  it('throws outside a frame, which gives it no port', () => {
    expect(() => connect(() => {})).toThrow(/runs in an app's widget frame/);
  });

  it('posts ready, and renders once it has its props, with the theme and size it has', async () => {
    const { host, received } = frame();
    const render = vi.fn();
    connect(render);
    await vi.waitFor(() => expect(received).toEqual([{ type: 'ready', protocol: PROTOCOL_VERSION }]));
    host.postMessage({ type: 'theme', theme: DARK_THEME });
    host.postMessage({ type: 'size', size: { width: 200, height: 36 } });
    await tick();
    expect(render).not.toHaveBeenCalled();
    host.postMessage({ type: 'props', props: PROPS });
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(1));
    expect(render.mock.calls[0]![0]).toEqual({ ...PROPS, theme: DARK_THEME, size: { width: 200, height: 36 } });
    // A port delivers in order, so once the new size has rendered, the message before it has been taken
    host.postMessage({ type: 'nothing' });
    host.postMessage({ type: 'size', size: { width: 300, height: 36 } });
    await vi.waitFor(() => expect(render.mock.calls.at(-1)![0].size).toEqual({ width: 300, height: 36 }));
    expect(render).toHaveBeenCalledTimes(2);
  });

  it("sets the theme's tokens on the document, and applies the CSS setting", async () => {
    const { host } = frame();
    connect(() => {});
    host.postMessage({ type: 'theme', theme: DARK_THEME });
    host.postMessage({ type: 'props', props: PROPS });
    await vi.waitFor(() => expect(document.head.querySelector('style')?.textContent).toBe('input { color: red; }'));
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--mq-color-text')).toBe(DARK_THEME.colors.text);
    expect(root.style.getPropertyValue('--mq-palette-0')).toBe(DARK_THEME.palette[0]);
    expect(root.style.getPropertyValue('--mq-radius')).toBe(DARK_THEME.radius);
    expect(root.style.colorScheme).toBe('dark');
    expect(root.dataset.mqColorScheme).toBe('dark');
    host.postMessage({ type: 'theme', theme: { ...DARK_THEME, palette: ['#000'] } });
    host.postMessage({ type: 'props', props: { ...PROPS, settings: {} } });
    await vi.waitFor(() => expect(document.head.querySelector('style')).toBeNull());
    expect(root.style.getPropertyValue('--mq-palette-1')).toBe('');
  });

  it("posts the widget's outputs", async () => {
    const { host, received } = frame();
    const widget = connect(() => {});
    expect(widget.state).toBeUndefined();
    host.postMessage({ type: 'props', props: PROPS });
    await vi.waitFor(() => expect(widget.state?.label).toBe('Symbol'));
    widget.update({ '': wire.str('MSFT') });
    await vi.waitFor(() => expect(received.at(-1)).toEqual({ type: 'update', outputs: { '': wire.str('MSFT') } }));
  });
});
