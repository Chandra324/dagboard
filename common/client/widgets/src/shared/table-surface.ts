import { useMemo } from 'react';
import {
  useComputedColorScheme,
  useMantineTheme,
  type MantineTheme,
} from '@mantine/core';
import { cv } from '@microquant/ui-kit/core/utils/constants.ts';

/**
 * The surface colours that the table widgets share: Table, Drill Down Table and Ag Grid
 * draw their headers, rows, striped rows, hovered rows and borders in these, from the app's Mantine
 * theme, so the three look alike in both colour schemes. A row is the widget card's own colour, and
 * the header a shade off it, lighter in dark as it's darker in light. Selected rows,
 * heatmap cells and grouped rows draw their own colours over these.
 */
interface TableSurface {
  header: string;
  row: string;
  stripedRow: string;
  hoveredRow: string;
  border: string;
}

/** The tables' surface in `scheme`. */
export function tableSurface(
  theme: MantineTheme,
  scheme: 'light' | 'dark'
): TableSurface {
  return scheme === 'dark'
    ? {
        header: theme.colors.dark[4],
        row: theme.colors.dark[6],
        stripedRow: theme.colors.dark[5],
        hoveredRow: theme.colors.dark[3],
        border: cv.border,
      }
    : {
        header: theme.colors.gray[4],
        row: theme.white,
        stripedRow: theme.colors.gray[0],
        hoveredRow: theme.colors.gray[1],
        border: cv.border,
      };
}

/** The tables' surface in the colour scheme the page shows. */
export function useTableSurface(): TableSurface {
  const theme = useMantineTheme();
  const scheme = useComputedColorScheme(undefined, {
    getInitialValueInEffect: false,
  });
  return useMemo(() => tableSurface(theme, scheme), [theme, scheme]);
}
