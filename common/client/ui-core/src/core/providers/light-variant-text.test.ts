// The light variants' text in the light scheme: each Mantine colour's, such as an Alert's
// title on its tint, passes WCAG AA's 4.5:1 at every primary shade an appearance can pick, such as
// the app's 9 and studio's 5, where Mantine's own doesn't.
import {
  DEFAULT_THEME,
  mergeMantineTheme,
  v8CssVariablesResolver,
  type MantineTheme,
} from '@mantine/core';
import { normalColorPalette } from '@microquant/widgets/shared/utils/colors-util.ts';
import { describe, expect, it } from 'vitest';

import {
  LIGHT_VARIANT_DARKENING,
  LIGHT_VARIANT_TEXT,
  primaryLightText,
} from './light-variant-text.ts';

type Rgba = [number, number, number, number];

/** A colour as Mantine writes one: #rrggbb, or rgba() */
function parse(color: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (hex) {
    return [0, 2, 4]
      .map((at) => parseInt(hex.slice(at, at + 2), 16))
      .concat(1) as Rgba;
  }
  const parts = /^rgba?\(([^)]+)\)$/.exec(color)?.[1];
  if (parts) {
    const [r, g, b, a = 1] = parts.split(',').map(Number);
    return [r!, g!, b!, a];
  }
  throw new Error(`Not a colour: ${color}`);
}

/** A colour over an opaque one */
function over([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

/** WCAG's relative luminance */
function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr! + 0.7152 * lg! + 0.0722 * lb!;
}

function contrast(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

const WHITE: Rgba = [255, 255, 255, 1];
const COLORS = Object.keys(LIGHT_VARIANT_DARKENING);
const SHADES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * The light variant of `color` in the light scheme, at a primary shade: its text and the tint it's
 * on, over the light page, with Mantine's variables or the app's over them. With `primary`, the
 * colour is the theme's primary, with that colour's shades.
 */
function lightVariant(
  color: string,
  shade: (typeof SHADES)[number],
  own: Record<string, string> | ((theme: MantineTheme) => Record<string, string>),
  primary?: string
): { text: Rgba; tint: Rgba } {
  const theme = mergeMantineTheme(DEFAULT_THEME, {
    primaryShade: { light: shade, dark: shade },
    ...(primary && {
      colors: { [color]: normalColorPalette(primary) },
      primaryColor: color,
    }),
  });
  const mantine = v8CssVariablesResolver(theme);
  const variables: Record<string, string> = {
    ...mantine.variables,
    ...mantine.light,
    ...(typeof own === 'function' ? own(theme) : own),
  };
  // A var() by its value; a color-mix() with black as CSS mixes it
  const resolve = (css: string): Rgba => {
    const named = /^var\((--[\w-]+)\)$/.exec(css)?.[1];
    if (named) return resolve(variables[named]!);
    const mixed =
      /^color-mix\(in srgb, (var\(--[\w-]+\)), black (\d+)%\)$/.exec(css);
    if (mixed) {
      const [r, g, b] = resolve(mixed[1]!);
      const kept = 1 - Number(mixed[2]) / 100;
      return [r * kept, g * kept, b * kept, 1];
    }
    return parse(css);
  };
  return {
    text: resolve(`var(--mantine-color-${color}-light-color)`),
    tint: over(resolve(`var(--mantine-color-${color}-light)`), WHITE),
  };
}

describe("the light variants' text in the light scheme", () => {
  it.each(COLORS)('passes AA for %s on its tint at every primary shade', (color) => {
    for (const shade of SHADES) {
      const { text, tint } = lightVariant(color, shade, LIGHT_VARIANT_TEXT);
      expect(
        contrast(text, tint),
        `${color} at shade ${shade}`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("fixes Mantine's own, which is under AA for yellow, orange and green at the app's shade 9", () => {
    for (const color of ['yellow', 'orange', 'green']) {
      const { text, tint } = lightVariant(color, 9, {});
      expect(contrast(text, tint), color).toBeLessThan(4.5);
    }
  });

  it('darkens no colour more than it needs, so each stays its own hue', () => {
    for (const [color, black] of Object.entries(LIGHT_VARIANT_DARKENING)) {
      if (black === 0) continue;
      const lighter = Object.fromEntries(
        Object.entries(LIGHT_VARIANT_TEXT).map(([name, value]) => [
          name,
          value.replace(` ${black}%)`, ` ${black - 3}%)`),
        ])
      );
      const { text, tint } = lightVariant(color, 9, lighter);
      expect(contrast(text, tint), color).toBeLessThan(4.6);
    }
  });
});

// Primary colours an appearance can pick: the app's and studio's defaults, and some whose shade 9
// is light, as yellow's is
const PRIMARIES = [
  '#1F7A7F',
  '#6aabaf',
  '#228be6',
  '#fcc419',
  '#94d82d',
  '#ff922b',
  '#000000',
  '#ffffff',
];

/** The theme with `primary` as its primary colour, at a light primary shade */
function withPrimary(primary: string, shade: (typeof SHADES)[number]): MantineTheme {
  return mergeMantineTheme(DEFAULT_THEME, {
    colors: { customPrimary: normalColorPalette(primary) },
    primaryColor: 'customPrimary',
    primaryShade: { light: shade, dark: shade },
  });
}

describe("the primary colour's light variant in the light scheme", () => {
  it.each(PRIMARIES)('passes AA for %s on its tint at every primary shade', (primary) => {
    for (const shade of SHADES) {
      const { text, tint } = lightVariant('customPrimary', shade, primaryLightText, primary);
      expect(contrast(text, tint), `${primary} at shade ${shade}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("fixes Mantine's own, which is under AA for the app's teal at its shade 9", () => {
    const { text, tint } = lightVariant('customPrimary', 9, {}, '#1F7A7F');
    expect(contrast(text, tint)).toBeLessThan(4.5);
  });

  it('darkens the primary no more than it needs, so it stays its own hue', () => {
    for (const primary of PRIMARIES) {
      const value = Object.values(primaryLightText(withPrimary(primary, 9)))[0]!;
      const black = Number(/ (\d+)%\)$/.exec(value)?.[1] ?? 0);
      if (black === 0) continue;
      const lighter = {
        '--mantine-color-customPrimary-light-color': value.replace(` ${black}%)`, ` ${black - 1}%)`),
      };
      const { text, tint } = lightVariant('customPrimary', 9, lighter, primary);
      expect(contrast(text, tint), primary).toBeLessThan(4.6);
    }
  });

  it("leaves a primary that is one of Mantine's colours to their list", () => {
    const theme = mergeMantineTheme(DEFAULT_THEME, { primaryColor: 'teal' });
    expect(primaryLightText(theme)).toEqual({});
  });
});
