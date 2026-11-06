// The surface the table widgets share: one set of colours from the theme, a shade apart
// for the header and the striped rows, in each colour scheme.
import { DEFAULT_THEME } from '@mantine/core';
import { describe, expect, it } from 'vitest';

import { tableSurface } from './table-surface.ts';

describe('tableSurface', () => {
  it("takes the rows from the card's colour, and the header and stripes a shade off it", () => {
    const light = tableSurface(DEFAULT_THEME, 'light');
    expect(light.row).toBe(DEFAULT_THEME.white);
    expect(light.stripedRow).toBe(DEFAULT_THEME.colors.gray[0]);
    expect(light.header).toBe(DEFAULT_THEME.colors.gray[4]);

    const dark = tableSurface(DEFAULT_THEME, 'dark');
    expect(dark.row).toBe(DEFAULT_THEME.colors.dark[6]);
    expect(dark.stripedRow).toBe(DEFAULT_THEME.colors.dark[5]);
    expect(dark.header).toBe(DEFAULT_THEME.colors.dark[4]);
  });

  it('gives each scheme its own header, row, striped and hovered colours, and the theme\'s border', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { header, row, stripedRow, hoveredRow, border } = tableSurface(
        DEFAULT_THEME,
        scheme
      );
      expect(new Set([header, row, stripedRow, hoveredRow]).size).toBe(4);
      expect(border).toBe('var(--mantine-color-default-border)');
    }
  });
});
