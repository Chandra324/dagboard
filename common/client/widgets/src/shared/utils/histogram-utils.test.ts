import { describe, expect, test } from 'vitest';

import {
  binsOf,
  DENSITY_STEPS,
  kernelDensity,
  normalDensity,
  normalized,
} from './histogram-utils.ts';

describe('binsOf', () => {
  test('counts values in bins a step wide, where the greatest value starts the last, as the Highcharts histograms do', () => {
    // 4 bins: 3 steps of 1 from 0, so 3 starts the last bin
    expect(binsOf([0, 0.5, 1, 2.9, 3], 4)).toEqual({
      counts: [2, 1, 1, 1],
      labels: ['0.00', '1.00', '2.00', '3.00'],
      min: 0,
      max: 3,
      step: 1,
    });
    expect(binsOf([1500, 3000], 2).labels).toEqual(['1,500.00', '3,000.00']);
  });

  test('labels bins narrower than a hundredth, such as returns, with enough decimals to tell them apart', () => {
    const returns = Array.from(
      { length: 500 },
      (_, i) => Math.sin(i * 7.3) * 0.03
    );
    const { labels } = binsOf(returns, 20);
    expect(new Set(labels).size).toBe(20);
    expect(labels[0]).toMatch(/^-0\.0300$/);
    expect(binsOf([0, 0.009], 10).labels).toEqual([
      '0.000',
      '0.001',
      '0.002',
      '0.003',
      '0.004',
      '0.005',
      '0.006',
      '0.007',
      '0.008',
      '0.009',
    ]);
  });

  test('labels bins that start between hundredths with the decimals they need', () => {
    expect(binsOf([0.5, 3.5], 4).labels).toEqual([
      '0.50',
      '1.50',
      '2.50',
      '3.50',
    ]);
    expect(binsOf([0, 7.5], 4).labels).toEqual([
      '0.00',
      '2.50',
      '5.00',
      '7.50',
    ]);
    expect(binsOf([0, 1], 4).labels).toEqual(['0.00', '0.33', '0.67', '1.00']);
  });

  test('labels bins under a millionth wide in scientific notation, rather than as 0', () => {
    const { labels } = binsOf([1e-7, 2e-7], 5);
    expect(labels).toEqual([
      '1.00e-7',
      '1.25e-7',
      '1.50e-7',
      '1.75e-7',
      '2.00e-7',
    ]);
  });

  test('puts values that are all the same in the first bin, and keeps a bin for one', () => {
    expect(binsOf([2, 2, 2], 3).counts).toEqual([3, 0, 0]);
    expect(binsOf([1, 5], 1).counts).toEqual([2]);
  });

  test('takes a series too long to spread into Math.min', () => {
    const values = Array.from({ length: 300_000 }, (_, i) => i);
    expect(binsOf(values, 2)).toMatchObject({
      counts: [299_999, 1],
      max: 299_999,
    });
  });
});

describe('the density curves', () => {
  const values = [1, 2, 2, 3, 3, 3, 4, 4, 5];

  test("estimate the values' density at evenly spaced points, which normalized adds up to 1", () => {
    const density = kernelDensity(values, 1, 5);
    expect(density).toHaveLength(DENSITY_STEPS);
    expect(density[0]![0]).toBe(1);
    // Highest about the mean, 3
    const [peak] = density.reduce((top, point) =>
      point[1] > top[1] ? point : top
    );
    expect(peak).toBeCloseTo(3, 1);
    // A wider bandwidth flattens it
    expect(kernelDensity(values, 1, 5, 2)[500]![1]).toBeLessThan(
      density[500]![1]
    );
    const sum = normalized(density).reduce((total, [, y]) => total + y, 0);
    expect(sum).toBeCloseTo(1);
  });

  test("draw the normal distribution of the values' mean and deviation, around the mean", () => {
    const normal = normalDensity(values, 1, 5);
    expect(normal).toHaveLength(DENSITY_STEPS + 1);
    expect(normal[0]![0]).toBeCloseTo(1);
    expect(normal.at(-1)![0]).toBeCloseTo(5);
    // At the mean: 1 / (sd √(2π)), with a standard deviation of 1.15
    const sd = Math.sqrt(12 / 9);
    expect(normal[500]![1]).toBeCloseTo(1 / (sd * Math.sqrt(2 * Math.PI)));
  });

  test('are none for values that are all the same', () => {
    expect(kernelDensity([2, 2], 2, 2)).toEqual([]);
    expect(normalDensity([2, 2], 2, 2)).toEqual([]);
  });
});
