// The histograms' numbers: their values' bins, as the Histogram and the Single Histogram
// count them, and the density curves they draw over the bins, a kernel density estimate and a
// normal distribution.
import { formatNumber } from './col-utils.ts';

/** The values counted in bins of equal width, from the least value to the greatest. */
export interface Bins {
  /** How many values each bin has. */
  counts: number[];
  /**
   * Each bin's label: the value it starts at, as `1,234.50`, with as many decimals as tell the
   * bins apart, such as `-0.0300` and `-0.0268` for returns.
   */
  labels: string[];
  min: number;
  max: number;
  /** Each bin's width, so the bins span `min` to `max + step`, or 0 for one bin or equal values. */
  step: number;
}

// Whether `value` is written in full with `decimals` decimals
const exactAt = (value: number, decimals: number) => {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
};

// Past this many decimals, the labels are in scientific notation: numeral writes a number under
// a millionth in size as 0
const MOST_DECIMALS = 6;

/**
 * The numeral format of the bins' labels: two decimals, or more where a bin is narrower than a
 * hundredth, so that the labels of two bins are never the same, or where the bins start between
 * hundredths, at most one more than the bins' width needs.
 */
export function binFormat(min: number, max: number, step: number): string {
  if (!(step > 0) || !Number.isFinite(step)) return '0,0.00';
  const needed = Math.max(2, Math.ceil(-Math.log10(step)) + 1);
  if (needed > MOST_DECIMALS) {
    // Enough digits that the bins' starts differ, in scientific notation
    const size = Math.max(Math.abs(min), Math.abs(max));
    const digits = Math.min(
      Math.max(Math.ceil(Math.log10(size / step)) + 1, 2),
      15
    );
    return `0.${'0'.repeat(digits)}e+0`;
  }
  let decimals = 2;
  while (
    decimals < needed &&
    !(exactAt(min, decimals) && exactAt(step, decimals))
  )
    decimals++;
  return `0,0.${'0'.repeat(decimals)}`;
}

/**
 * The values in `count` bins, as the Highcharts histograms count them: each bin is a step wide,
 * where `count - 1` steps span the values, so the greatest value starts the last bin. Values that
 * are all the same go in the first bin. There must be at least one value.
 */
export function binsOf(values: readonly number[], count: number): Bins {
  // Not Math.min(...values), which runs out of stack on a long series
  const min = values.reduce((least, value) => Math.min(least, value));
  const max = values.reduce((most, value) => Math.max(most, value));
  const step = count > 1 ? (max - min) / (count - 1) : 0;
  const counts = new Array<number>(Math.max(count, 1)).fill(0);
  for (const value of values) {
    const bin = step > 0 ? Math.floor((value - min) / step) : 0;
    counts[bin] = counts[bin]! + 1;
  }
  const format = binFormat(min, max, step);
  return {
    counts,
    labels: counts.map((_, bin) => formatNumber(min + step * bin, format)),
    min,
    max,
    step,
  };
}

// The standard normal distribution's density at u
const gaussian = (u: number) => Math.exp((u * u) / -2) / Math.sqrt(2 * Math.PI);

// Scott's bandwidth, as pandas' density plot uses
// (http://yaroslavvb.com/papers/scott-multivariate.pdf)
function scottsBandwidth(values: readonly number[]): number {
  const n = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const sd = Math.sqrt(
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n
  );
  return 1.059 * sd * n ** (-1 / 5);
}

/** The points a density curve has from its least value to its greatest, as pandas' density plot. */
export const DENSITY_STEPS = 1000;

/**
 * The values' kernel density estimate, with a Gaussian kernel and Scott's bandwidth times
 * `bandwidthFactor`, at `DENSITY_STEPS` points from `min` to `max`. None when the values are all
 * the same, which leaves no width to spread them over.
 */
export function kernelDensity(
  values: readonly number[],
  min: number,
  max: number,
  bandwidthFactor = 1
): [number, number][] {
  const bandwidth = scottsBandwidth(values) * bandwidthFactor;
  if (!(max > min) || !(bandwidth > 0)) return [];
  const step = (max - min) / DENSITY_STEPS;
  return Array.from({ length: DENSITY_STEPS }, (_, index) => {
    const x = min + step * index;
    const density = values.reduce(
      (sum, value) => sum + gaussian((x - value) / bandwidth),
      0
    );
    return [x, density / (values.length * bandwidth)];
  });
}

/** A curve's points with their values scaled to add up to 1, as the Histogram draws its estimate. */
export function normalized(points: [number, number][]): [number, number][] {
  const total = points.reduce((sum, [, y]) => sum + y, 0);
  return total > 0 ? points.map(([x, y]) => [x, y / total]) : points;
}

/**
 * The density of the normal distribution with the values' mean and standard deviation, at
 * `DENSITY_STEPS + 1` points over a range around the mean that takes in `min` and `max`. None when
 * the values are all the same.
 */
export function normalDensity(
  values: readonly number[],
  min: number,
  max: number
): [number, number][] {
  const n = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
  if (!(variance > 0)) return [];
  const sd = Math.sqrt(variance);
  const range = Math.max(mean - min, max - mean);
  const step = (2 * range) / DENSITY_STEPS;
  return Array.from({ length: DENSITY_STEPS + 1 }, (_, index) => {
    const x = mean - range + step * index;
    return [
      x,
      Math.exp(-((x - mean) ** 2) / (2 * variance)) /
        (sd * Math.sqrt(2 * Math.PI)),
    ];
  });
}
