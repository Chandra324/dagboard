// The SDK for outside widgets: what a widget package's script imports and bundles. See
// the README: connect() to the host, the values in the wire format, the theme's tokens, and the
// messages' types.
export { connect, CSS_SETTING, type Render, type Widget, type WidgetState } from './connect.ts';
export {
  type FrameProps,
  type JsonValue,
  PROTOCOL_VERSION,
  type WidgetMessage,
  type HostMessage,
  type WidgetSize,
  type WidgetTheme,
  type WireValue,
} from './protocol.ts';
export { applyTheme, DARK_THEME, LIGHT_THEME, themeVariables } from './theme.ts';
export { scalarOf, wire } from './values.ts';
