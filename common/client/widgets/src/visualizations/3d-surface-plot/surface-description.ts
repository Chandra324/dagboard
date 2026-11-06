// What a screen reader says of the 3D Surface Plot, whose WebGL canvas it can't read: the Z column
// it draws over its X and Y columns, how many values each axis has, and the range of Z. It is in
// the chosen language, with its numbers in the chosen formats, as the ECharts charts' description.

import { useMemo } from 'react';
import { numberFormat, t } from '@microquant/model/core/i18n/locale';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';

/** The plot as the description reads it: its columns' names, and the grid it draws. */
export interface DescribedSurface {
  xName: string;
  yName: string;
  zName: string;
  x: readonly unknown[];
  y: readonly unknown[];
  // A row per Y value, a column per X value, with a gap where the series has no point
  z: readonly (readonly (number | null)[])[];
}

// A value as the description gives it, in the chosen formats: 1,234.5
const valueOf = (value: number) =>
  numberFormat({ maximumSignificantDigits: 6 }).format(value);

/** The description of the plot: its columns, how many X and Y values, and the range of Z. */
export function describeSurface({ xName, yName, zName, x, y, z }: DescribedSurface): string {
  const values = z.flat().filter((value): value is number => Number.isFinite(value));
  if (!values.length) return t('3D surface plot with no data.');
  const least = values.reduce((min, value) => Math.min(min, value));
  const most = values.reduce((max, value) => Math.max(max, value));
  return [
    t('3D surface plot of {z} over {x} and {y}.', { z: zName, x: xName, y: yName }),
    t('{xCount, plural, one {# value} other {# values}} of {x} and {yCount, plural, one {# value} other {# values}} of {y}.', {
      xCount: x.length,
      x: xName,
      yCount: y.length,
      y: yName,
    }),
    t('{z} ranges from {least} to {most}.', { z: zName, least: valueOf(least), most: valueOf(most) }),
  ].join(' ');
}

/** The plot's description, which follows the language and formats chosen in the app's settings. */
export function useSurfaceDescription(surface: DescribedSurface): string {
  const { formats, language } = useLocaleChoice();
  const { xName, yName, zName, x, y, z } = surface;
  return useMemo(
    () => describeSurface({ xName, yName, zName, x, y, z }),
    // describeSurface reads the language and formats itself
    [xName, yName, zName, x, y, z, formats, language]
  );
}
