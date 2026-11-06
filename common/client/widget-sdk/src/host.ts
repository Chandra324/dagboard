// The host's side of an outside widget's frame, with no UI library: ui-core's
// WidgetFrame and the harness both frame a package with it. It adds the iframe, with FRAME_SANDBOX
// and no referrer, to a container. Once the frame's document has loaded, it posts `load` with the
// package and a port, and then speaks only on that port: the theme, the size and the props once the
// widget is ready and whenever they change, and the widget's updates, heights and errors back. A
// frame that loads a second document has navigated away from the app's, and is stopped, since the
// new document could be anyone's; so is a widget that isn't ready in time.
import { FRAME_FAILURES } from './frame-document.ts';
import {
  FRAME_SANDBOX,
  type FrameProps,
  type HostMessage,
  isWidgetMessage,
  LOAD,
  type LoadMessage,
  PROTOCOL_VERSION,
  type WidgetSize,
  type WidgetTheme,
  type WireValue,
} from './protocol.ts';

/** How long a widget has to post `ready` once its frame is added, by default. */
const READY_TIMEOUT_MS = 15_000;

/**
 * Why the host stopped a widget, as data, for the app to say in its own language: it didn't start
 * in time, it speaks another `version` of the messages, it left its frame, its frame didn't open,
 * the frame's bootstrap saw its script or code fail with no text of their own or its script not
 * load, or it failed with its own `message`, which is the widget's text, and empty where it has none.
 */
export type StopReason =
  | { kind: 'not-started' }
  | { kind: 'version'; version: number }
  | { kind: 'left-frame' }
  | { kind: 'no-frame' }
  | { kind: 'script-failed' }
  | { kind: 'code-failed' }
  | { kind: 'script-not-loaded' }
  | { kind: 'failed'; message: string };

// The frame's own failures, by their text
const FRAME_FAILURE_KINDS = new Map<string, StopReason>([
  [FRAME_FAILURES.script, { kind: 'script-failed' }],
  [FRAME_FAILURES.code, { kind: 'code-failed' }],
  [FRAME_FAILURES.load, { kind: 'script-not-loaded' }],
]);

export interface FrameHostOptions {
  /** The frame's document: FRAME_FILE at the app's base. */
  src: string;
  /** The frame's title, for assistive technology: the widget's label or type. */
  title: string;
  /** The package's script. */
  script: string;
  /** The package's stylesheet, if it has one. */
  stylesheet?: string;
  /** The widget posted its outputs. */
  onUpdate: (outputs: Record<string, WireValue>) => void;
  /** The widget posted its content's height. */
  onHeight?: (height: number) => void;
  /** The widget was stopped, and why: in English, and as data for the app's own words. Its frame is gone. */
  onStop: (reason: string, why: StopReason) => void;
  /** How long the widget has to post `ready`, in ms. Default: READY_TIMEOUT_MS. */
  readyTimeoutMs?: number;
}

export interface FrameHost {
  /** The frame. */
  readonly iframe: HTMLIFrameElement;
  /** Gives the widget its slot, now if it's ready, or once it is. */
  setProps(props: FrameProps): void;
  /** Gives the widget the app's theme. */
  setTheme(theme: WidgetTheme): void;
  /** Gives the widget its box's size. */
  setSize(size: WidgetSize): void;
  /** Removes the frame and closes its port. */
  dispose(): void;
}

/** Frames a widget package in `container`. */
export function createFrameHost(container: HTMLElement, options: FrameHostOptions): FrameHost {
  const { src, title, script, stylesheet, onUpdate, onHeight, onStop, readyTimeoutMs = READY_TIMEOUT_MS } = options;
  const iframe = container.ownerDocument.createElement('iframe');
  iframe.setAttribute('sandbox', FRAME_SANDBOX);
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.title = title;
  iframe.style.cssText = 'display:block;width:100%;height:100%;border:0;background:transparent';

  let port: MessagePort | undefined;
  let loads = 0;
  let ready = false;
  let disposed = false;
  // The last of each, which the widget gets when it's ready
  const latest = new Map<HostMessage['type'], HostMessage>();

  const send = (message: HostMessage) => {
    latest.set(message.type, message);
    if (ready && !disposed) {
      port?.postMessage(message);
    }
  };

  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    clearTimeout(timer);
    iframe.removeEventListener('load', onLoad);
    if (port) {
      port.onmessage = null;
      port.close();
    }
    iframe.remove();
  };

  const stop = (reason: string, why: StopReason) => {
    if (!disposed) {
      dispose();
      onStop(reason, why);
    }
  };

  const timer = setTimeout(() => stop("The widget didn't start", { kind: 'not-started' }), readyTimeoutMs);

  const receive = (data: unknown) => {
    if (disposed || !isWidgetMessage(data)) {
      return;
    }
    switch (data.type) {
      case 'ready':
        if (data.protocol !== PROTOCOL_VERSION) {
          stop(`The widget speaks version ${data.protocol} of the frame's messages, and this app ${PROTOCOL_VERSION}`, {
            kind: 'version',
            version: data.protocol,
          });
          return;
        }
        if (!ready) {
          ready = true;
          clearTimeout(timer);
          for (const type of ['theme', 'size', 'props'] as const) {
            const message = latest.get(type);
            if (message) {
              port?.postMessage(message);
            }
          }
        }
        return;
      case 'update':
        if (ready) {
          onUpdate(data.outputs);
        }
        return;
      case 'height':
        onHeight?.(data.height);
        return;
      case 'error':
        stop(data.message || 'The widget failed', FRAME_FAILURE_KINDS.get(data.message) ?? { kind: 'failed', message: data.message });
        return;
    }
  };

  function onLoad() {
    loads += 1;
    if (loads > 1) {
      stop('The widget left its frame, so it was stopped', { kind: 'left-frame' });
      return;
    }
    const target = iframe.contentWindow;
    if (!target) {
      stop("The widget's frame didn't open", { kind: 'no-frame' });
      return;
    }
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = (event) => receive(event.data);
    const load: LoadMessage = { type: LOAD, protocol: PROTOCOL_VERSION, script, ...(stylesheet === undefined ? {} : { stylesheet }) };
    // The frame's origin is opaque, so no target origin names it: the first document the frame loads
    // is the app's own, and nothing else gets the port
    target.postMessage(load, '*', [channel.port2]);
  }

  iframe.addEventListener('load', onLoad);
  iframe.src = src;
  container.append(iframe);

  return {
    iframe,
    setProps: (props) => send({ type: 'props', props }),
    setTheme: (theme) => send({ type: 'theme', theme }),
    setSize: (size) => send({ type: 'size', size }),
    dispose,
  };
}
