import { useMemo } from 'react';
import { useComputedColorScheme, useMantineTheme } from '@mantine/core';
import { cv } from '@microquant/ui-kit/core/utils/constants.ts';
import { themeQuartz } from 'ag-grid-community';

import { useTableSurface } from '../table-surface.ts';

export default function useAgGridTheme() {
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme(undefined, {
    getInitialValueInEffect: false,
  });
  // On the same surface as the other tables
  const surface = useTableSurface();

  return useMemo(
    () =>
      themeQuartz.withParams({
        backgroundColor: surface.row,
        foregroundColor:
          colorScheme == 'dark' ? theme.white : theme.colors.dark[6],
        headerBackgroundColor: surface.header,
        oddRowBackgroundColor: surface.stripedRow,
        rowHoverColor: surface.hoveredRow,
        fontFamily: theme.fontFamily,
        // The page's weight, which ag-grid 36 no longer inherits by default
        fontWeight: 'inherit',
        fontSize: theme.fontSizes.md,
        accentColor: cv.primary,
        borderColor: surface.border,
        wrapperBorderRadius: theme.radius.md,
      }),
    [theme, colorScheme, surface]
  );
}
