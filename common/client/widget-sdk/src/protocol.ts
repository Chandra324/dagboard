// The messages between an app and an outside widget in its sandboxed frame. The host
// posts `load` once, to the frame's window, with the package's script and stylesheet and one end of
// a MessageChannel. Every other message goes over that port, so no other window can speak for the
// widget or read its slot. They are plain JSON, which postMessage copies, and slots' values are in
// the wire format's JSON, as the gateway writes them.
import type { ValueJson } from '@microquant/contracts/shared/wire_types';

/** This protocol's version, which `load` and `ready` carry. */
export const PROTOCOL_VERSION = 1;

/**
 * The frame's sandbox: scripts, and nothing else. Its origin is opaque, so it can't reach the app's
 * storage, cookies or page, and it can't open popups, submit forms or navigate the page.
 */
export const FRAME_SANDBOX = 'allow-scripts';

/** The type of the message that hands the frame its package and its port. */
export const LOAD = 'microquant:widget-load';

/** Where the frame's bootstrap leaves the port for the widget's script: a property of the frame's window. */
export const PORT_GLOBAL = '__microquantWidgetPort';

/** A JSON value. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/** A slot's value in the wire format's JSON, such as `{scalar: {string: 'AAPL'}}`. */
export type WireValue = ValueJson;

/** What the host posts to the frame's window, with the port. */
export interface LoadMessage {
  type: typeof LOAD;
  protocol: number;
  /** The package's script. */
  script: string;
  /** The package's stylesheet, if it has one. */
  stylesheet?: string;
}

/** The app's theme, as CSS values, which the SDK sets as the frame's `--mq-*` variables. */
export interface WidgetTheme {
  colorScheme: 'light' | 'dark';
  colors: {
    text: string;
    dimmed: string;
    background: string;
    border: string;
    primary: string;
    error: string;
  };
  /** The charts' series colours, in order. */
  palette: string[];
  fontFamily: string;
  fontFamilyMonospace: string;
  fontSize: string;
  radius: string;
}

/** The widget's box, in CSS pixels. */
export interface WidgetSize {
  width: number;
  height: number;
}

/** The widget's slot: today's widget props, with its values in the wire format. */
export interface FrameProps {
  label: string;
  disabled: boolean;
  required: boolean;
  /** Its settings, by name, as a dagboard saves them in jsonSettings. */
  settings: Record<string, JsonValue>;
  /** Its inputs' values, by slot name. */
  inputs: Record<string, WireValue>;
  /** Its outputs' values, by slot name: an input's value, or what a visualization sent back. */
  outputs: Record<string, WireValue>;
}

/** What the host posts on the port, once the widget is ready, and again when it changes. */
export type HostMessage =
  | { type: 'props'; props: FrameProps }
  | { type: 'theme'; theme: WidgetTheme }
  | { type: 'size'; size: WidgetSize };

/** What the widget posts on the port. */
export type WidgetMessage =
  /** It's listening: the host then posts its theme, size and props. */
  | { type: 'ready'; protocol: number }
  /** Its outputs, by slot name, as onWidgetUpdate takes them in the app. */
  | { type: 'update'; outputs: Record<string, WireValue> }
  /** The height of its content, in CSS pixels, which an input's frame takes. */
  | { type: 'height'; height: number }
  /** It failed, and why. The host stops it. */
  | { type: 'error'; message: string };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether `data` is a message a widget may post: the frame's code isn't trusted, so the host checks each one. */
export function isWidgetMessage(data: unknown): data is WidgetMessage {
  if (!isObject(data)) {
    return false;
  }
  switch (data.type) {
    case 'ready':
      return typeof data.protocol === 'number';
    case 'update':
      return isObject(data.outputs) && Object.values(data.outputs).every(isObject);
    case 'height':
      return typeof data.height === 'number' && Number.isFinite(data.height) && data.height >= 0;
    case 'error':
      return typeof data.message === 'string';
    default:
      return false;
  }
}

/** Whether `data` is a message the host posts. */
export function isHostMessage(data: unknown): data is HostMessage {
  if (!isObject(data)) {
    return false;
  }
  switch (data.type) {
    case 'props':
      return isObject(data.props);
    case 'theme':
      return isObject(data.theme);
    case 'size':
      return isObject(data.size);
    default:
      return false;
  }
}
