import type { MantineColorsTuple } from '@mantine/core';
import {
  DARK_HSL,
  MATRIX_HSL,
  MATRIX_RGB,
} from '@microquant/ui-kit/core/utils/constants.ts';
import chroma, { type Color } from 'chroma-js';

export function darkColorPalette(colorHex: string): MantineColorsTuple {
  return createDarkPalletFromHsl(chroma(colorHex).hsl());
}

export function normalColorPalette(colorHex: string): MantineColorsTuple {
  const hsl = chroma(colorHex).hsl();
  const rgb = chroma(colorHex).rgb();
  return createColorPalletsFromRgb(rgb, hsl);
}

function normalizeValueLinear(value: number, min: number, max: number) {
  return (value - min) / (max - min);
}

// A number to color: a finite one. A float column holds NaN and the infinities as the text
// protobuf JSON writes them, 'NaN', 'Infinity' and '-Infinity', which a scale can't place
const isColored = (number: unknown): number is number =>
  typeof number === 'number' && Number.isFinite(number);

/**
 * A colour for each number, on the scale through `lowMidHighColors`, from the lowest number's to
 * the highest's, and none for a missing one, NaN or an infinity, which leaves its cell uncoloured
 * and the scale to the others
 */
export function getHeatmapColor(
  numbers: (number | null)[],
  lowMidHighColors: string[]
): (Color | undefined)[] {
  const present = numbers.filter(isColored);
  // Not Math.min(...present), which runs out of stack on a long series
  const minNumber = present.reduce((least, n) => Math.min(least, n), Infinity);
  const maxNumber = present.reduce((most, n) => Math.max(most, n), -Infinity);
  const maxFromZeroCenter = Math.max(Math.abs(minNumber), Math.abs(maxNumber));
  const minFromZeroCenter = -maxFromZeroCenter;

  const scaleFn = chroma.scale(lowMidHighColors).mode('hsl');
  return numbers.map((number) => {
    if (!isColored(number)) {
      return undefined;
    }
    // Numbers that are all 0 span no range: they're the middle of the scale, as a 0 among others
    // is, not chroma's grey for a missing number, which 0 / 0 would give
    if (maxFromZeroCenter === 0) {
      return scaleFn(0.5);
    }
    return scaleFn(
      normalizeValueLinear(number, minFromZeroCenter, maxFromZeroCenter)
    );
  });
}

export function getBwContrast(color: Color) {
  return chroma.contrast(color.hex(), '#fff') > 4.5 ? '#fff' : '#000';
}

export function darken(color: string, amount: number) {
  return chroma(color).darken(amount).hex();
}

function checkHsl(hsl: [number, number, number]): [number, number, number] {
  let [h, s, l] = hsl;
  h = h < 0 ? 0 : h > 360 ? 360 : h;
  s = s < 0 ? 0 : s > 100 ? 100 : s;
  l = l < 0 ? 0 : l > 100 ? 100 : l;
  return [h, s, l];
}

function distance(
  rgb1: [number, number, number],
  rgb2: [number, number, number]
): number {
  /** RGB distance in R^3 */
  return Math.sqrt(
    (rgb1[0] - rgb2[0]) ** 2 +
      (rgb1[1] - rgb2[1]) ** 2 +
      (rgb1[2] - rgb2[2]) ** 2
  );
}

function findClosestRgb(targetRgb: [number, number, number]) {
  /** Finds the closest RGB tuples in ref map. */
  let minDist = Infinity;
  let minIndices = [-1, -1];
  let minRgb = null;
  MATRIX_RGB.forEach((row, i) => {
    row.forEach((rgb, j) => {
      const dist = distance(rgb, targetRgb);
      if (dist < minDist) {
        minDist = dist;
        minIndices = [i, j];
        minRgb = rgb;
      }
    });
  });
  return { minDist, minIndices, minRgb };
}

function findClosestLightness(targetHsl: [number, number, number]) {
  /** Finds the closest Lightness in darkness ref map. */
  let minDist = Infinity;
  let minIndex = -1;
  let minLightness = -1.0;
  DARK_HSL.forEach(([_h, _s, l], j) => {
    const dist = Math.abs(l - targetHsl[2]);
    if (dist < minDist) {
      minDist = dist;
      minIndex = j;
      minLightness = l;
    }
  });
  return { minDist, minIndex, minLightness };
}

function createDarkPalletFromHsl(
  hsl: [number, number, number]
): MantineColorsTuple {
  const { minLightness } = findClosestLightness(hsl);
  const deltaDarkL = hsl[2] - minLightness;
  const darkPalletHex = DARK_HSL.map(
    ([_h, _s, l]): [number, number, number] => {
      return checkHsl([hsl[0], hsl[1], l + deltaDarkL]) as [
        number,
        number,
        number,
      ];
    }
  )
    .sort((a, b) => b[2] - a[2] || b[1] - a[1])
    .map((hsl) => chroma.hsl(...hsl).hex()) as unknown as MantineColorsTuple;

  return darkPalletHex;
}

function createColorPalletsFromRgb(
  rgb: [number, number, number],
  hsl: [number, number, number]
) {
  const { minIndices } = findClosestRgb(rgb);
  const minI = minIndices[0] || 0;
  const minJ = minIndices[1] || 0;
  const minRow = MATRIX_HSL[minI] || [[0, 0, 0]];
  const minHsl = minRow[minJ] || [0, 0, 0];
  const deltas = [0, 1, 2].map((i) => (hsl[i] || 0) - (minHsl[i] || 0));
  const palletHsl = minRow
    .map((hsl) => {
      return checkHsl(
        hsl.map((component, index) => component + (deltas[index] || 0)) as [
          number,
          number,
          number,
        ]
      );
    })
    .sort((a, b) => b[2] - a[2] || b[1] - a[1]);

  const palletRgb = palletHsl.map((hsl) => chroma.hsl(...hsl).rgb());
  const palletHex = palletRgb.map(([r, g, b]) => chroma.rgb(r, g, b).hex());

  return palletHex as unknown as MantineColorsTuple;
}
