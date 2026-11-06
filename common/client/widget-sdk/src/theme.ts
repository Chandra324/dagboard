// The theme's tokens in a widget's frame: the app's colours, fonts and radius, which the
// host posts, as CSS variables a widget's own CSS can use, such as `color: var(--mq-color-dimmed)`.
import type { WidgetTheme } from './protocol.ts';

/** The CSS variables of a theme: `--mq-color-<name>`, `--mq-palette-<i>` for each chart colour, the fonts and the radius. */
export function themeVariables(theme: WidgetTheme): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(theme.colors).map(([name, value]) => [`--mq-color-${name}`, value])),
    ...Object.fromEntries(theme.palette.map((color, i) => [`--mq-palette-${i}`, color])),
    '--mq-font-family': theme.fontFamily,
    '--mq-font-family-monospace': theme.fontFamilyMonospace,
    '--mq-font-size': theme.fontSize,
    '--mq-radius': theme.radius,
  };
}

/**
 * Sets a theme's variables on `root`, the frame's document element, with its colour scheme, so the
 * browser draws form controls and scrollbars to match, and `data-mq-color-scheme` for a widget's CSS.
 */
export function applyTheme(root: HTMLElement, theme: WidgetTheme): void {
  for (let i = root.style.length - 1; i >= 0; i--) {
    const name = root.style.item(i);
    if (name.startsWith('--mq-palette-')) {
      root.style.removeProperty(name);
    }
  }
  for (const [name, value] of Object.entries(themeVariables(theme))) {
    root.style.setProperty(name, value);
  }
  root.style.colorScheme = theme.colorScheme;
  root.dataset.mqColorScheme = theme.colorScheme;
}

/** The app's default light theme, from Mantine's defaults, for the harness and for tests. */
export const LIGHT_THEME: WidgetTheme = {
  colorScheme: 'light',
  colors: {
    text: '#000',
    dimmed: '#495057',
    background: '#fff',
    border: '#ced4da',
    primary: '#228be6',
    error: '#fa5252',
  },
  palette: ['#2caffe', '#544fc5', '#00e272', '#fe6a35', '#6b8abc', '#d568fb', '#2ee0ca', '#fa4b42', '#feb56a', '#91e8e1'],
  fontFamily: '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
  fontFamilyMonospace: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  fontSize: '14px',
  radius: '4px',
};

/** The app's default dark theme, for the harness and for tests. */
export const DARK_THEME: WidgetTheme = {
  ...LIGHT_THEME,
  colorScheme: 'dark',
  colors: {
    text: '#c9c9c9',
    dimmed: '#b8b8b8',
    background: '#242424',
    border: '#424242',
    primary: '#1971c2',
    error: '#e03131',
  },
};
