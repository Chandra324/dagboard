import { useEffect, useMemo, useState, type RefObject } from 'react';
import {
  getPrimaryShade,
  useComputedColorScheme,
  useMantineTheme,
  type MantineTheme,
} from '@mantine/core';
import type { WidgetTheme } from '@microquant/widget-sdk/protocol.ts';
import {
  paletteOf,
  useChartTheme,
} from '@microquant/widgets/shared/chart-theme.ts';

// The theme an outside widget gets in its frame: the app's colour scheme, colours,
// fonts and radius, as Mantine's CSS variables have them where the widget is, with the
// appearance's overrides, and the charts' palette from the appearance's dashboard theme.

// The theme's colours and the Mantine variables they're read from
const VARIABLES: Record<keyof WidgetTheme['colors'], string> = {
  text: '--mantine-color-text',
  dimmed: '--mantine-color-dimmed',
  background: '--mantine-color-body',
  border: '--mantine-color-default-border',
  primary: '--mantine-primary-color-filled',
  error: '--mantine-color-error',
};

/** The theme from Mantine's own theme, as its default CSS variables give it, before the page is drawn. */
function themeOf(
  theme: MantineTheme,
  colorScheme: 'light' | 'dark',
  palette: string[]
): WidgetTheme {
  const dark = colorScheme === 'dark';
  const { colors } = theme;
  return {
    colorScheme,
    colors: {
      text: dark ? colors.dark[0] : theme.black,
      dimmed: dark ? colors.dark[2] : colors.gray[6],
      background: dark ? colors.dark[7] : theme.white,
      border: dark ? colors.dark[4] : colors.gray[4],
      primary:
        colors[theme.primaryColor]?.[getPrimaryShade(theme, colorScheme)] ??
        colors.blue[6],
      error: dark ? colors.red[8] : colors.red[6],
    },
    palette,
    fontFamily: theme.fontFamily ?? 'sans-serif',
    fontFamilyMonospace: theme.fontFamilyMonospace ?? 'monospace',
    fontSize: theme.fontSizes.sm ?? '14px',
    radius:
      theme.radius[theme.defaultRadius as string] ?? `${theme.defaultRadius}`,
  };
}

/**
 * The theme for the outside widget drawn in `element`: Mantine's variables as computed there, which
 * hold the appearance's overrides, else Mantine's theme.
 */
export function useFrameTheme(
  element: RefObject<HTMLElement | null>
): WidgetTheme {
  const mantine = useMantineTheme();
  const colorScheme = useComputedColorScheme('light');
  // The charts' series colours, as the appearance sets them
  const { withoutColorAxis } = useChartTheme();
  const fallback = useMemo(
    () => themeOf(mantine, colorScheme, paletteOf(withoutColorAxis) ?? []),
    [mantine, colorScheme, withoutColorAxis]
  );
  const [theme, setTheme] = useState(fallback);
  useEffect(() => {
    const style = element.current && getComputedStyle(element.current);
    const read = (name: string, otherwise: string) =>
      style?.getPropertyValue(name).trim() || otherwise;
    setTheme({
      ...fallback,
      colors: Object.fromEntries(
        Object.entries(VARIABLES).map(([color, name]) => [
          color,
          read(name, fallback.colors[color as keyof WidgetTheme['colors']]),
        ])
      ) as WidgetTheme['colors'],
      fontFamily: read('--mantine-font-family', fallback.fontFamily),
      fontFamilyMonospace: read(
        '--mantine-font-family-monospace',
        fallback.fontFamilyMonospace
      ),
      fontSize: read('--mantine-font-size-sm', fallback.fontSize),
      radius: read('--mantine-radius-default', fallback.radius),
    });
  }, [element, fallback]);
  return theme;
}
