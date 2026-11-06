import { expect, test } from 'vitest';

import {
  darkColorPalette,
  getHeatmapColor,
  normalColorPalette,
} from './colors-util.ts';

test('validate normal color scheme', () => {
  expect(normalColorPalette('#0c8949')).toStrictEqual([
    '#f3fdf8',
    '#d1fae4',
    '#a5f1cb',
    '#73e4aa',
    '#49d68e',
    '#27d07b',
    '#18c06a',
    '#11af5f',
    '#0d9c52',
    '#0c8949',
  ]);
});

test('validate dark color scheme', () => {
  expect(darkColorPalette('#3d5291')).toStrictEqual([
    '#b0bcde',
    '#98a7d4',
    '#4c66b4',
    '#3d5291',
    '#26335a',
    '#222d50',
    '#1a233e',
    '#141b30',
    '#111729',
    '#0b0e19',
  ]);

  expect(darkColorPalette('#0c8949')).toStrictEqual([
    '#abf8d1',
    '#8cf5bf',
    '#29ec88',
    '#12d16f',
    '#0c8949',
    '#0b7c42',
    '#096435',
    '#07522c',
    '#064927',
    '#05341c',
  ]);
});

test('colours a long series, which Math.min(...numbers) runs out of stack on', () => {
  const numbers = Array.from(
    { length: 200_000 },
    (_, index) => index - 100_000
  );
  const colors = getHeatmapColor(
    [...numbers, null],
    ['#0000ff', '#ffffff', '#ff0000']
  );
  expect(colors).toHaveLength(200_001);
  expect(colors[0]!.hex()).toBe('#0000ff');
  expect(colors[100_000]!.hex()).toBe('#ffffff');
  expect(colors.at(-1)).toBeUndefined();
});
