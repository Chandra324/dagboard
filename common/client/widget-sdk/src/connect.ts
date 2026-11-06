// The widget's side of the frame: what an outside widget's script calls. connect()
// takes the port the frame's bootstrap left on the window, posts `ready`, and calls the widget's
// render with its state each time the host posts its props, theme or size, once it has its props.
// It sets the theme's tokens as CSS variables on the document, applies a CSS setting as the default
// widgets' frames do, and posts the content's height, which an input's frame takes.
import {
  type FrameProps,
  type HostMessage,
  isHostMessage,
  PORT_GLOBAL,
  PROTOCOL_VERSION,
  type WidgetMessage,
  type WidgetSize,
  type WidgetTheme,
  type WireValue,
} from './protocol.ts';
import { applyTheme } from './theme.ts';

/** What the widget draws from: its slot, and the app's theme and its box once the host has sent them. */
export interface WidgetState extends FrameProps {
  theme?: WidgetTheme;
  size?: WidgetSize;
}

export interface Widget {
  /** The last state the host sent, once it has sent the props. */
  readonly state: WidgetState | undefined;
  /** Posts the widget's outputs, by slot name, in the wire format, as built-in widgets call onWidgetUpdate. */
  update(outputs: Record<string, WireValue>): void;
}

export type Render = (state: WidgetState, widget: Widget) => void;

/** The name of the setting whose CSS a widget's frame applies, as the default widgets' frames do. */
export const CSS_SETTING = 'CSS';

/** The port the frame's bootstrap left, or none outside a frame. */
function framePort(): MessagePort | undefined {
  const port = (globalThis as Record<string, unknown>)[PORT_GLOBAL];
  return typeof port === 'object' && port !== null && 'postMessage' in port ? (port as MessagePort) : undefined;
}

/**
 * Connects the widget to its host, and calls `render` with its state whenever the host changes it.
 * It throws outside an app's widget frame, which gives it the port: try a widget in the harness.
 */
export function connect(render: Render): Widget {
  const port = framePort();
  if (!port) {
    throw new Error("connect() runs in an app's widget frame, which gives it the host's port: try the widget in the harness");
  }
  const root = document.documentElement;
  let props: FrameProps | undefined;
  let theme: WidgetTheme | undefined;
  let size: WidgetSize | undefined;
  let css: HTMLStyleElement | undefined;
  const post = (message: WidgetMessage) => port.postMessage(message);

  const widget: Widget = {
    get state() {
      return props && { ...props, theme, size };
    },
    update: (outputs) => post({ type: 'update', outputs }),
  };

  const applyCss = (settings: FrameProps['settings']) => {
    const text = settings[CSS_SETTING];
    if (typeof text === 'string' && text !== '') {
      css ??= document.head.appendChild(document.createElement('style'));
      css.textContent = text;
    } else {
      css?.remove();
      css = undefined;
    }
  };

  const receive = (message: HostMessage) => {
    switch (message.type) {
      case 'props':
        props = message.props;
        applyCss(props.settings);
        break;
      case 'theme':
        theme = message.theme;
        applyTheme(root, theme);
        break;
      case 'size':
        size = message.size;
        break;
    }
    if (props) {
      render(widget.state!, widget);
    }
  };

  port.addEventListener('message', (event: MessageEvent) => {
    if (isHostMessage(event.data)) {
      receive(event.data);
    }
  });
  port.start();

  // The content's height, for an input's frame, which grows and shrinks with it
  let height = -1;
  const report = () => {
    const next = Math.ceil(document.body.getBoundingClientRect().height);
    if (next !== height) {
      height = next;
      post({ type: 'height', height });
    }
  };
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(report).observe(document.body);
  }

  post({ type: 'ready', protocol: PROTOCOL_VERSION });
  return widget;
}
